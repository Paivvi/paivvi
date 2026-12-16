"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarClock,
  Check,
  Loader2,
  Pencil,
  Plus,
  Repeat2,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Modal } from "@/components/ui";
import { monthLabelLong, todayISO } from "@/lib/dates";
import { centsToInput, formatBRL, parseMoneyToCents } from "@/lib/money";
import { defaultExpenseMethodId, expenseMethods } from "@/lib/payment-methods";
import type {
  Account,
  Category,
  PaymentMethod,
  RecurringRule,
  TxType,
} from "@/lib/types";

type Draft = {
  type: TxType;
  description: string;
  amount: string;
  category_id: string;
  account_id: string;
  method_id: string;
  next_date: string;
  active: boolean;
};

function emptyDraft(type: TxType): Draft {
  return {
    type,
    description: "",
    amount: "",
    category_id: "",
    account_id: "",
    method_id: "",
    next_date: todayISO(),
    active: true,
  };
}

const MONTH_OPTIONS = [
  { value: "01", label: "Janeiro" },
  { value: "02", label: "Fevereiro" },
  { value: "03", label: "Março" },
  { value: "04", label: "Abril" },
  { value: "05", label: "Maio" },
  { value: "06", label: "Junho" },
  { value: "07", label: "Julho" },
  { value: "08", label: "Agosto" },
  { value: "09", label: "Setembro" },
  { value: "10", label: "Outubro" },
  { value: "11", label: "Novembro" },
  { value: "12", label: "Dezembro" },
];

export function RecurringClient({
  rules,
  categories,
  accounts,
  methods,
}: {
  rules: RecurringRule[];
  categories: Category[];
  accounts: Account[];
  methods: PaymentMethod[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringRule | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft("despesa"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launching, setLaunching] = useState(false);
  const [launchOpen, setLaunchOpen] = useState(false);
  const [launchMonth, setLaunchMonth] = useState(todayISO().slice(0, 7));
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [launchResult, setLaunchResult] = useState<string | null>(null);

  const availableMethods = expenseMethods(methods, draft.method_id || null);
  const income = rules.filter((rule) => rule.type === "receita");
  const expenses = rules.filter((rule) => rule.type === "despesa");
  const activeRules = rules.filter((rule) => rule.active === 1);

  const excludedAccountIds = new Set(
    accounts.filter((account) => account.include_in_total === 0).map((account) => account.id)
  );
  const isGeneralRule = (rule: RecurringRule) =>
    !rule.account_id || !excludedAccountIds.has(rule.account_id);
  const summaryActiveRules = activeRules.filter(isGeneralRule);
  const excludedActiveCount = activeRules.length - summaryActiveRules.length;

  const activeIncomeTotal = income
    .filter((rule) => rule.active === 1 && isGeneralRule(rule))
    .reduce((acc, rule) => acc + rule.amount_cents, 0);
  const activeExpenseTotal = expenses
    .filter((rule) => rule.active === 1 && isGeneralRule(rule))
    .reduce((acc, rule) => acc + rule.amount_cents, 0);
  const activeBalance = activeIncomeTotal - activeExpenseTotal;
  const launchYear = launchMonth.slice(0, 4);
  const launchMonthNumber = launchMonth.slice(5, 7);
  const baseYear = Number(todayISO().slice(0, 4));
  const launchYears = [baseYear - 1, baseYear, baseYear + 1, baseYear + 2].map(String);

  function openNew(type: TxType) {
    setEditing(null);
    setDraft({
      ...emptyDraft(type),
      method_id: type === "despesa" ? defaultExpenseMethodId(methods) : "",
    });
    setError(null);
    setOpen(true);
  }

  function openEdit(rule: RecurringRule) {
    setEditing(rule);
    setDraft({
      type: rule.type,
      description: rule.description,
      amount: centsToInput(rule.amount_cents),
      category_id: rule.category_id ?? "",
      account_id: rule.account_id ?? "",
      method_id: rule.method_id ?? "",
      next_date: rule.next_date ?? todayISO(),
      active: rule.active === 1,
    });
    setError(null);
    setOpen(true);
  }

  async function save() {
    const amount = parseMoneyToCents(draft.amount);
    if (!draft.description.trim()) {
      setError("Informe a descrição.");
      return;
    }
    if (amount === null || amount <= 0) {
      setError("Informe um valor maior que zero.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const payload = {
        type: draft.type,
        description: draft.description,
        amount_cents: amount,
        category_id: draft.category_id || null,
        account_id: draft.account_id || null,
        method_id: draft.type === "despesa" ? draft.method_id || null : null,
        next_date: draft.next_date || null,
        active: draft.active,
      };
      const res = await fetch(editing ? `/api/recurring/${editing.id}` : "/api/recurring", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível salvar.");
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(rule: RecurringRule) {
    if (!window.confirm(`Excluir a conta recorrente "${rule.description}"?`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/recurring/${rule.id}`, { method: "DELETE" });
      if (res.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(rule: RecurringRule) {
    setBusy(true);
    try {
      const res = await fetch(`/api/recurring/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: rule.active !== 1 }),
      });
      if (res.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  function openLaunch() {
    setLaunchMonth(todayISO().slice(0, 7));
    setLaunchError(null);
    setLaunchOpen(true);
  }

  async function launchSelectedMonth() {
    setLaunching(true);
    setLaunchError(null);
    setLaunchResult(null);
    try {
      const res = await fetch("/api/recurring/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month: launchMonth }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        created?: number;
        skipped?: number;
      };
      if (!res.ok) {
        setLaunchError(data.error ?? "Não foi possível lançar.");
        return;
      }
      setLaunchOpen(false);
      setLaunchResult(
        `${data.created ?? 0} lançamento(s) previsto(s) criado(s) em ${monthLabelLong(launchMonth)}${
          data.skipped ? ` · ${data.skipped} já existiam e foram ignorados` : ""
        }.`
      );
      router.refresh();
    } catch {
      setLaunchError("Falha de conexão. Tente novamente.");
    } finally {
      setLaunching(false);
    }
  }

  function renderRule(rule: RecurringRule) {
    const category = categories.find((item) => item.id === rule.category_id);
    const account = accounts.find((item) => item.id === rule.account_id);
    const method = methods.find((item) => item.id === rule.method_id);
    return (
      <li key={rule.id} className="flex items-start gap-3 px-5 py-3">
        <span
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            rule.type === "receita"
              ? "bg-brand-50 text-brand-700"
              : "bg-rose-50 text-rose-500"
          }`}
        >
          {rule.type === "receita" ? (
            <ArrowUpCircle className="h-4 w-4" />
          ) : (
            <ArrowDownCircle className="h-4 w-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-slate-800">{rule.description}</p>
            <Badge tone={rule.active === 1 ? "brand" : "slate"}>
              {rule.active === 1 ? "Ativo" : "Pausado"}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-slate-500">
            {formatBRL(rule.amount_cents)} · todo mês
            {category ? ` · ${category.name}` : ""}
            {account
              ? ` · ${account.name}${
                  account.include_in_total === 0 ? " (fora do saldo)" : ""
                }`
              : ""}
            {rule.type === "despesa" && method ? ` · ${method.name}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => toggleActive(rule)}
            disabled={busy}
            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100"
          >
            {rule.active === 1 ? "Pausar" : "Ativar"}
          </button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Editar"
            onClick={() => openEdit(rule)}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Excluir"
            className="text-rose-500 hover:bg-rose-50"
            onClick={() => remove(rule)}
            disabled={busy}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </li>
    );
  }

  const draftCategories = categories.filter((category) => category.type === draft.type);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
            Planejamento
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Contas Recorrentes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Despesas e receitas que se repetem todo mês.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={openLaunch} disabled={launching}>
            {launching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CalendarClock className="h-4 w-4" />
            )}
            Lançar contas recorrentes
          </Button>
          <Button onClick={() => openNew("despesa")}>
            <Plus className="h-4 w-4" /> Nova recorrência
          </Button>
        </div>
      </div>

      {launchResult ? (
        <div className="rounded-xl border border-brand-100 bg-brand-50 px-3 py-2 text-xs font-medium text-brand-900">
          {launchResult}
        </div>
      ) : null}

      {rules.length > 0 ? (
        <Card className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <Repeat2 className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-800">Resumo das recorrências</p>
                <p className="text-[11px] text-slate-500">
                  {summaryActiveRules.length} conta
                  {summaryActiveRules.length === 1 ? "" : "s"} ativa
                  {summaryActiveRules.length === 1 ? "" : "s"} no saldo geral
                  {excludedActiveCount > 0
                    ? ` · ${excludedActiveCount} fora do saldo`
                    : ""}{" "}
                  · valores mensais
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 px-2 py-2 sm:min-w-[360px] sm:bg-transparent sm:p-0">
              <div className="text-center sm:text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Receitas
                </p>
                <p className="mt-0.5 text-xs font-semibold text-brand-700 sm:text-sm">
                  {formatBRL(activeIncomeTotal)}
                </p>
              </div>
              <div className="border-x border-slate-200 text-center sm:border-0 sm:text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Despesas
                </p>
                <p className="mt-0.5 text-xs font-semibold text-rose-600 sm:text-sm">
                  {formatBRL(activeExpenseTotal)}
                </p>
              </div>
              <div className="text-center sm:text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Sobra
                </p>
                <p
                  className={`mt-0.5 text-xs font-semibold sm:text-sm ${
                    activeBalance >= 0 ? "text-brand-700" : "text-rose-600"
                  }`}
                >
                  {formatBRL(activeBalance)}
                </p>
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {rules.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Repeat2 className="h-10 w-10" />}
            title="Nenhuma conta recorrente cadastrada"
            description="Cadastre contas fixas como aluguel, internet, salário ou assinaturas. Ao lançar o mês, elas entram como previsto para você confirmar."
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <CardHeader
              title="Receitas recorrentes"
              subtitle={`${income.length} recorrente${income.length === 1 ? "" : "s"}`}
              action={<Badge tone="brand">{income.length}</Badge>}
            />
            {income.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-slate-500">
                Nenhuma receita recorrente.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">{income.map(renderRule)}</ul>
            )}
          </Card>
          <Card className="overflow-hidden">
            <CardHeader
              title="Despesas recorrentes"
              subtitle={`${expenses.length} recorrente${expenses.length === 1 ? "" : "s"}`}
              action={<Badge tone="amber">{expenses.length}</Badge>}
            />
            {expenses.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-slate-500">
                Nenhuma despesa recorrente.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">{expenses.map(renderRule)}</ul>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={editing ? "Editar conta recorrente" : "Nova conta recorrente"}
        description="O lançamento entra como previsto; você confirma quando pagar ou receber."
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  type: "despesa",
                  method_id: defaultExpenseMethodId(methods),
                }))
              }
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                draft.type === "despesa"
                  ? "bg-white text-rose-600 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Despesa
            </button>
            <button
              type="button"
              onClick={() => setDraft((current) => ({ ...current, type: "receita", method_id: "" }))}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                draft.type === "receita"
                  ? "bg-white text-brand-700 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Receita
            </button>
          </div>

          <Field label="Descrição">
            <input
              className="input"
              value={draft.description}
              onChange={(event) =>
                setDraft((current) => ({ ...current, description: event.target.value }))
              }
              placeholder="Ex.: Aluguel, Internet, Salário"
            />
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Valor">
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                  R$
                </span>
                <input
                  className="input pl-9"
                  inputMode="decimal"
                  value={draft.amount}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, amount: event.target.value }))
                  }
                  placeholder="0,00"
                />
              </div>
            </Field>
            <Field label="Dia do mês" className="min-w-0">
              <input
                className="input w-full min-w-0 text-base"
                type="date"
                value={draft.next_date}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, next_date: event.target.value }))
                }
              />
            </Field>
          </div>

          <div className={`grid gap-3 ${draft.type === "despesa" ? "sm:grid-cols-2" : ""}`}>
            <Field label="Categoria">
              <select
                className="select"
                value={draft.category_id}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, category_id: event.target.value }))
                }
              >
                <option value="">Sem categoria</option>
                {draftCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Conta">
              <select
                className="select"
                value={draft.account_id}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, account_id: event.target.value }))
                }
              >
                <option value="">Sem conta</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </Field>
            {draft.type === "despesa" ? (
              <Field label="Forma de pagamento" className="sm:col-span-2">
                <select
                  className="select"
                  value={draft.method_id}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, method_id: event.target.value }))
                  }
                >
                  <option value="">Sem forma</option>
                  {availableMethods.map((method) => (
                    <option key={method.id} value={method.id}>
                      {method.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(event) =>
                setDraft((current) => ({ ...current, active: event.target.checked }))
              }
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            Ativa (aparece ao lançar o mês)
          </label>

          {error ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {error}
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Salvar conta recorrente
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={launchOpen}
        onClose={() => {
          if (!launching) setLaunchOpen(false);
        }}
        title="Lançar contas recorrentes"
        description="Escolha o mês e confirme. As contas entram como previsto para você conferir depois."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Mês">
              <select
                className="select"
                value={launchMonthNumber}
                onChange={(event) =>
                  setLaunchMonth(`${launchYear}-${event.target.value}`)
                }
              >
                {MONTH_OPTIONS.map((month) => (
                  <option key={month.value} value={month.value}>
                    {month.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ano">
              <select
                className="select"
                value={launchYear}
                onChange={(event) =>
                  setLaunchMonth(`${event.target.value}-${launchMonthNumber}`)
                }
              >
                {launchYears.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="rounded-xl border border-brand-100 bg-brand-50 px-3 py-2.5 text-xs leading-relaxed text-brand-900">
            <p>
              Serão lançadas{" "}
              <strong>
                {activeRules.length} conta{activeRules.length === 1 ? "" : "s"} ativa
                {activeRules.length === 1 ? "" : "s"}
              </strong>{" "}
              em <strong>{monthLabelLong(launchMonth)}</strong>, como previsto.
            </p>
            <p className="mt-1">
              Contas já lançadas nesse mês serão ignoradas, sem duplicar.
            </p>
            <p className="mt-1">
              Em cartões, o mês escolhido é o da fatura: a data da compra é ajustada para cair
              nesse vencimento.
            </p>
          </div>

          {activeRules.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              Nenhuma conta recorrente está ativa. Ative pelo menos uma antes de lançar.
            </div>
          ) : null}

          {launchError ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {launchError}
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setLaunchOpen(false)}
              disabled={launching}
            >
              Cancelar
            </Button>
            <Button
              onClick={launchSelectedMonth}
              disabled={launching || activeRules.length === 0}
            >
              {launching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CalendarClock className="h-4 w-4" />
              )}
              Confirmar lançamento
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
