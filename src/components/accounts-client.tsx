"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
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
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);

  const [methodOpen, setMethodOpen] = useState(false);
  const [editingMethod, setEditingMethod] = useState<PaymentMethod | null>(null);
  const [methodName, setMethodName] = useState("");
  const [methodError, setMethodError] = useState<string | null>(null);
  const [methodBusy, setMethodBusy] = useState(false);
  const [quickMethod, setQuickMethod] = useState("");

  const total = balances.reduce((acc, item) => acc + item.balance, 0);

  function openNewAccount() {
    setEditingAccount(null);
    setName("");
    setKind("bank");
    setInitialBalance("");
    setAccountError(null);
    setAccountOpen(true);
  }

  function openEditAccount(account: Account) {
    setEditingAccount(account);
    setName(account.name);
    setKind(account.kind);
    setInitialBalance(centsToInput(account.initial_balance_cents));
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
          body: JSON.stringify({ name, kind, initial_balance: initialBalance || "0" }),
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

  function openNewMethod() {
    setEditingMethod(null);
    setMethodName("");
    setMethodError(null);
    setMethodOpen(true);
  }

  function openEditMethod(method: PaymentMethod) {
    setEditingMethod(method);
    setMethodName(method.name);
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
        body: JSON.stringify({ name: methodName }),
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
    if (!window.confirm(`Arquivar a forma "${method.name}"?`)) return;
    const res = await fetch(`/api/methods/${method.id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
            Patrimônio
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Contas</h1>
          <p className="mt-1 text-sm text-slate-500">
            {formatBRL(total)} em {balances.length} conta{balances.length === 1 ? "" : "s"}
          </p>
        </div>
        <Button onClick={openNewAccount} className="self-start sm:self-auto">
          <Plus className="h-4 w-4" /> Nova conta
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {balances.map(({ account, balance }) => (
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
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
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
        ))}
      </div>

      <Card>
        <CardHeader
          title="Formas de pagamento"
          subtitle="Pix, débito, crédito, dinheiro... usadas na captura"
        />
        <div className="p-5 pt-4">
          <div className="flex gap-2">
            <input
              className="input"
              value={quickMethod}
              onChange={(event) => setQuickMethod(event.target.value)}
              placeholder="Nova forma de pagamento"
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
            {methods.map((method) => (
              <li key={method.id} className="flex items-center gap-3 py-2.5">
                <CreditCard className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{method.name}</span>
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
              onChange={(event) => setKind(event.target.value as AccountKind)}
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
          <Field label="Nome">
            <input
              className="input"
              value={methodName}
              onChange={(event) => setMethodName(event.target.value)}
              placeholder="Ex.: Pix, Crédito, Dinheiro"
              autoFocus
            />
          </Field>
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
