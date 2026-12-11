"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  Landmark,
  Loader2,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  Utensils,
  Wallet,
} from "lucide-react";
import { Button, Card, CardHeader, Field, Modal } from "@/components/ui";
import { ACCOUNT_KIND_LABEL } from "@/lib/defaults";
import { centsToInput, formatBRL } from "@/lib/money";
import { isCashMethod } from "@/lib/payment-methods";
import type { Account, AccountKind, PaymentMethod } from "@/lib/types";

const KIND_OPTIONS: Array<{ value: AccountKind; label: string; icon: typeof Landmark }> = [
  { value: "bank", label: "Banco", icon: Landmark },
  { value: "cash", label: "Dinheiro", icon: Wallet },
  { value: "card", label: "Cartão", icon: CreditCard },
  { value: "benefit", label: "Benefício (VA/VR)", icon: Utensils },
  { value: "investment", label: "Investimento", icon: PiggyBank },
];

function KindIcon({ kind, className }: { kind: string; className?: string }) {
  const found = KIND_OPTIONS.find((option) => option.value === kind) ?? KIND_OPTIONS[0];
  const Icon = found.icon;
  return <Icon className={className} />;
}

export function AccountsClient({
  balances,
  methods,
}: {
  balances: Array<{ account: Account; balance: number }>;
  methods: PaymentMethod[];
}) {
  const router = useRouter();

  const [accountOpen, setAccountOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<AccountKind>("bank");
  const [initialBalance, setInitialBalance] = useState("");
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);

  const [methodOpen, setMethodOpen] = useState(false);
  const [editingMethod, setEditingMethod] = useState<PaymentMethod | null>(null);
  const [methodName, setMethodName] = useState("");
  const [methodIsCard, setMethodIsCard] = useState(false);
  const [methodClosingDay, setMethodClosingDay] = useState("");
  const [methodDueDay, setMethodDueDay] = useState("");
  const [methodError, setMethodError] = useState<string | null>(null);
  const [methodBusy, setMethodBusy] = useState(false);
  const [quickMethod, setQuickMethod] = useState("");

  const mainBalances = balances.filter(({ account }) => account.include_in_total !== 0);
  const benefitBalances = balances.filter(({ account }) => account.include_in_total === 0);
  const total = mainBalances.reduce((acc, item) => acc + item.balance, 0);
  const editingCash = Boolean(editingMethod && isCashMethod(editingMethod));

  function openNewAccount() {
    setEditingAccount(null);
    setName("");
    setKind("bank");
    setInitialBalance("");
    setIncludeInTotal(true);
    setAccountError(null);
    setAccountOpen(true);
  }

  function openEditAccount(account: Account) {
    setEditingAccount(account);
    setName(account.name);
    setKind(account.kind);
    setInitialBalance(centsToInput(account.initial_balance_cents));
    setIncludeInTotal(account.include_in_total !== 0);
    setAccountError(null);
    setAccountOpen(true);
  }

  async function saveAccount() {
    if (!name.trim()) {
      setAccountError("Informe o nome da conta.");
      return;
    }
    setAccountBusy(true);
    setAccountError(null);
    try {
      const res = await fetch(
        editingAccount ? `/api/accounts/${editingAccount.id}` : "/api/accounts",
        {
          method: editingAccount ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            kind,
            initial_balance: initialBalance || "0",
            include_in_total: includeInTotal,
          }),
        }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setAccountError(data.error ?? "Não foi possível salvar.");
        return;
      }
      setAccountOpen(false);
      router.refresh();
    } catch {
      setAccountError("Falha de conexão. Tente novamente.");
    } finally {
      setAccountBusy(false);
    }
  }

  async function removeAccount(account: Account) {
    if (
      !window.confirm(
        `Arquivar a conta "${account.name}"? Ela sai das opções, mas o histórico continua nos lançamentos.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/accounts/${account.id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  }

  async function reorder(resource: "accounts" | "methods", ids: string[]) {
    const res = await fetch("/api/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource, ids }),
    });
    if (res.ok) router.refresh();
  }

  async function moveAccount(
    scope: Array<{ account: Account; balance: number }>,
    index: number,
    direction: -1 | 1
  ) {
    const target = index + direction;
    if (target < 0 || target >= scope.length) return;
    const ids = balances.map(({ account }) => account.id);
    const first = ids.indexOf(scope[index].account.id);
    const second = ids.indexOf(scope[target].account.id);
    if (first < 0 || second < 0) return;
    [ids[first], ids[second]] = [ids[second], ids[first]];
    await reorder("accounts", ids);
  }

  async function moveMethod(index: number, direction: -1 | 1) {
    const ids = methods.map((method) => method.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    await reorder("methods", ids);
  }

  function openNewMethod() {
    setEditingMethod(null);
    setMethodName("");
    setMethodIsCard(false);
    setMethodClosingDay("");
    setMethodDueDay("");
    setMethodError(null);
    setMethodOpen(true);
  }

  function openEditMethod(method: PaymentMethod) {
    setEditingMethod(method);
    setMethodName(method.name);
    setMethodIsCard(method.is_credit_card === 1);
    setMethodClosingDay(method.closing_day ? String(method.closing_day) : "");
    setMethodDueDay(method.due_day ? String(method.due_day) : "");
    setMethodError(null);
    setMethodOpen(true);
  }

  async function saveMethod() {
    if (!methodName.trim()) {
      setMethodError("Informe o nome.");
      return;
    }
    setMethodBusy(true);
    setMethodError(null);
    try {
      const res = await fetch(editingMethod ? `/api/methods/${editingMethod.id}` : "/api/methods", {
        method: editingMethod ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: methodName,
          is_credit_card: methodIsCard,
          closing_day: methodIsCard && methodClosingDay ? Number(methodClosingDay) : null,
          due_day: methodIsCard && methodDueDay ? Number(methodDueDay) : null,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setMethodError(data.error ?? "Não foi possível salvar.");
        return;
      }
      setMethodOpen(false);
      setQuickMethod("");
      router.refresh();
    } finally {
      setMethodBusy(false);
    }
  }

  async function quickAddMethod() {
    if (!quickMethod.trim()) return;
    setMethodBusy(true);
    try {
      const res = await fetch("/api/methods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: quickMethod }),
      });
      if (res.ok) {
        setQuickMethod("");
        router.refresh();
      }
    } finally {
      setMethodBusy(false);
    }
  }

  async function removeMethod(method: PaymentMethod) {
    if (isCashMethod(method)) {
      window.alert("A forma À vista é obrigatória e não pode ser arquivada.");
      return;
    }
    if (!window.confirm(`Arquivar a forma "${method.name}"?`)) return;
    const res = await fetch(`/api/methods/${method.id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  }

  function renderAccount(
    scope: Array<{ account: Account; balance: number }>,
    index: number
  ) {
    const { account, balance } = scope[index];
    return (
      <Card key={account.id} className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
              <KindIcon kind={account.kind} className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">{account.name}</p>
              <p className="text-[11px] text-slate-500">
                {ACCOUNT_KIND_LABEL[account.kind] ?? account.kind}
                {account.is_food_benefit ? " · alimentação" : ""}
                {account.include_in_total === 0 ? " · fora do saldo" : ""}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Mover para cima"
              onClick={() => moveAccount(scope, index, -1)}
              disabled={index === 0}
            >
              <ChevronUp className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Mover para baixo"
              onClick={() => moveAccount(scope, index, 1)}
              disabled={index === scope.length - 1}
            >
              <ChevronDown className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Editar"
              onClick={() => openEditAccount(account)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Arquivar"
              className="text-rose-500 hover:bg-rose-50"
              onClick={() => removeAccount(account)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <p
          className={`mt-3 text-xl font-semibold tracking-tight ${
            balance < 0 ? "text-rose-600" : "text-slate-900"
          }`}
        >
          {formatBRL(balance)}
        </p>
        <p className="mt-0.5 text-[10px] text-slate-500">saldo calculado pelos confirmados</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
            Patrimônio
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Contas</h1>
          <p className="mt-1 text-sm text-slate-500">
            {formatBRL(total)} em {mainBalances.length} conta{mainBalances.length === 1 ? "" : "s"}
            {benefitBalances.length > 0
              ? ` · ${benefitBalances.length} conta${benefitBalances.length === 1 ? "" : "s"} à parte`
              : ""}
          </p>
        </div>
        <Button onClick={openNewAccount} className="shrink-0">
          <Plus className="h-4 w-4" /> Nova conta
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {mainBalances.map((_, index) => renderAccount(mainBalances, index))}
      </div>

      {benefitBalances.length > 0 ? (
        <div className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Fora do saldo geral</h2>
            <p className="text-[11px] text-slate-500">
              Benefícios VA/VR e contas que você deixou fora do saldo principal.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {benefitBalances.map((_, index) => renderAccount(benefitBalances, index))}
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Formas de pagamento"
          subtitle="À vista é obrigatória. Cartões aparecem nas despesas e nas faturas."
        />
        <div className="p-5 pt-4">
          <div className="flex gap-2">
            <input
              className="input"
              value={quickMethod}
              onChange={(event) => setQuickMethod(event.target.value)}
              placeholder="Nova forma de pagamento (além de À vista)"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void quickAddMethod();
                }
              }}
            />
            <Button
              onClick={quickAddMethod}
              disabled={methodBusy || !quickMethod.trim()}
              size="icon"
              className="h-11 w-11 shrink-0"
            >
              {methodBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            </Button>
          </div>

          <ul className="mt-2 divide-y divide-slate-100">
            {methods.map((method, index) => (
              <li key={method.id} className="flex items-center gap-2 py-2.5">
                <CreditCard className="h-4 w-4 shrink-0 text-slate-500" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-slate-700">{method.name}</p>
                  <p className="text-[10px] text-slate-500">
                    {isCashMethod(method)
                      ? "Obrigatória em todas as despesas"
                      : method.is_credit_card === 1
                        ? `Cartão de crédito${
                            method.closing_day
                              ? ` · fecha dia ${method.closing_day}`
                              : ""
                          }${method.due_day ? ` · vence dia ${method.due_day}` : ""}`
                        : "Não aparece em novas despesas"}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Mover para cima"
                  onClick={() => moveMethod(index, -1)}
                  disabled={index === 0}
                >
                  <ChevronUp className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Mover para baixo"
                  onClick={() => moveMethod(index, 1)}
                  disabled={index === methods.length - 1}
                >
                  <ChevronDown className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Editar"
                  onClick={() => openEditMethod(method)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Arquivar"
                  className="text-rose-500 hover:bg-rose-50"
                  onClick={() => removeMethod(method)}
                  disabled={isCashMethod(method)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
            {methods.length === 0 ? (
              <li className="py-6 text-center text-xs text-slate-500">Nenhuma forma cadastrada.</li>
            ) : null}
          </ul>
        </div>
      </Card>

      <Card className="p-4 text-xs leading-relaxed text-slate-500">
        O saldo de cada conta é calculado somando as receitas confirmadas e subtraindo as despesas
        confirmadas. Se a conta já existia antes de usar o app, informe um “saldo inicial”.
      </Card>

      <Modal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title={editingAccount ? "Editar conta" : "Nova conta"}
        description="Bancos, carteiras, cartões e benefícios (VA/VR)."
      >
        <div className="space-y-4">
          <Field label="Nome">
            <input
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Nubank, Carteira, Ticket VA"
              autoFocus
            />
          </Field>
          <Field label="Tipo">
            <select
              className="select"
              value={kind}
              onChange={(event) => {
                const next = event.target.value as AccountKind;
                setKind(next);
                if (!editingAccount) setIncludeInTotal(next !== "benefit");
              }}
            >
              {KIND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Saldo inicial (opcional)"
            hint="Use apenas se a conta já tinha saldo antes do primeiro lançamento registrado."
          >
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                R$
              </span>
              <input
                className="input pl-9"
                inputMode="decimal"
                value={initialBalance}
                onChange={(event) => setInitialBalance(event.target.value)}
                placeholder="0,00"
              />
            </div>
          </Field>
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <input
              type="checkbox"
              checked={includeInTotal}
              onChange={(event) => setIncludeInTotal(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span>
              <span className="block text-xs font-semibold text-slate-700">
                Incluir no saldo geral
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">
                Desmarque para VA/VR, vale-refeição ou qualquer saldo que você quer ver separado.
              </span>
            </span>
          </label>
          {accountError ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {accountError}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAccountOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={saveAccount} disabled={accountBusy}>
              {accountBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Salvar
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={methodOpen}
        onClose={() => setMethodOpen(false)}
        title={editingMethod ? "Editar forma" : "Nova forma de pagamento"}
      >
        <div className="space-y-4">
          <Field
            label="Nome"
            hint={
              editingCash
                ? "A forma À vista é obrigatória e não pode ser renomeada nem transformada em cartão."
                : undefined
            }
          >
            <input
              className="input"
              value={methodName}
              onChange={(event) => setMethodName(event.target.value)}
              placeholder="Ex.: C6, Nubank, XP"
              autoFocus
              disabled={editingCash}
            />
          </Field>
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <input
              type="checkbox"
              checked={methodIsCard}
              onChange={(event) => setMethodIsCard(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              disabled={editingCash}
            />
            <span>
              <span className="block text-xs font-semibold text-slate-700">
                É cartão de crédito
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">
                Permite configurar fechamento e vencimento da fatura.
              </span>
            </span>
          </label>
          {methodIsCard ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Dia de fechamento">
                <input
                  className="input"
                  inputMode="numeric"
                  type="number"
                  min={1}
                  max={31}
                  value={methodClosingDay}
                  onChange={(event) => setMethodClosingDay(event.target.value)}
                  placeholder="Ex.: 13"
                />
              </Field>
              <Field label="Dia de pagamento">
                <input
                  className="input"
                  inputMode="numeric"
                  type="number"
                  min={1}
                  max={31}
                  value={methodDueDay}
                  onChange={(event) => setMethodDueDay(event.target.value)}
                  placeholder="Ex.: 20"
                />
              </Field>
            </div>
          ) : null}
          {methodError ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {methodError}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMethodOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={saveMethod} disabled={methodBusy}>
              {methodBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Salvar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
