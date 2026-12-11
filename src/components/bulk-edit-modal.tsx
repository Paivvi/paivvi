"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button, Field, Modal } from "@/components/ui";
import { centsToInput, parseMoneyToCents } from "@/lib/money";
import { expenseMethods } from "@/lib/payment-methods";
import type {
  Account,
  Category,
  PaymentMethod,
  TransactionRow,
  TxStatus,
} from "@/lib/types";

const MIXED = "__mixed__";
const NONE = "__none__";

function commonOf<T>(values: T[]): { same: boolean; value: T | undefined } {
  if (values.length === 0) return { same: false, value: undefined };
  const first = values[0];
  return { same: values.every((value) => value === first), value: first };
}

export function BulkEditModal({
  open,
  onClose,
  onSaved,
  transactions,
  categories,
  accounts,
  methods,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  transactions: TransactionRow[];
  categories: Category[];
  accounts: Account[];
  methods: PaymentMethod[];
}) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [amountTouched, setAmountTouched] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [methodId, setMethodId] = useState("");
  const [status, setStatus] = useState<"" | TxStatus>("");
  const [categoryMixed, setCategoryMixed] = useState(false);
  const [accountMixed, setAccountMixed] = useState(false);
  const [methodMixed, setMethodMixed] = useState(false);
  const [statusMixed, setStatusMixed] = useState(false);
  const [amountMixed, setAmountMixed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const types = useMemo(
    () => Array.from(new Set(transactions.map((tx) => tx.type))),
    [transactions]
  );
  const commonType = types.length === 1 ? types[0] : null;
  const typeCategories = useMemo(
    () => (commonType ? categories.filter((category) => category.type === commonType) : []),
    [categories, commonType]
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);

    const amountCommon = commonOf(transactions.map((tx) => tx.amount_cents));
    setAmount(
      amountCommon.same && amountCommon.value !== undefined
        ? centsToInput(amountCommon.value)
        : ""
    );
    setAmountTouched(false);
    setAmountMixed(!amountCommon.same);

    const categoryCommon = commonOf(transactions.map((tx) => tx.category_id));
    setCategoryMixed(!categoryCommon.same);
    setCategoryId(categoryCommon.same ? categoryCommon.value ?? "" : MIXED);

    const accountCommon = commonOf(transactions.map((tx) => tx.account_id));
    setAccountMixed(!accountCommon.same);
    setAccountId(accountCommon.same ? accountCommon.value ?? "" : MIXED);

    const methodCommon = commonOf(transactions.map((tx) => tx.method_id));
    setMethodMixed(!methodCommon.same);
    setMethodId(methodCommon.same ? methodCommon.value ?? "" : MIXED);

    const statusCommon = commonOf(transactions.map((tx) => tx.status));
    setStatusMixed(!statusCommon.same);
    setStatus(statusCommon.same ? statusCommon.value ?? "" : "");
  }, [open, transactions]);

  const categoryMissing =
    Boolean(categoryId) &&
    categoryId !== MIXED &&
    categoryId !== NONE &&
    !typeCategories.some((category) => category.id === categoryId);
  const accountMissing =
    Boolean(accountId) &&
    accountId !== MIXED &&
    accountId !== NONE &&
    !accounts.some((account) => account.id === accountId);
  const methodMissing =
    Boolean(methodId) &&
    methodId !== MIXED &&
    methodId !== NONE &&
    !methods.some((method) => method.id === methodId);
  const availableMethods = expenseMethods(
    methods,
    methodId !== MIXED && methodId !== NONE ? methodId : null
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const updates: Record<string, unknown> = {};
    if (amountTouched && amount.trim()) {
      const cents = parseMoneyToCents(amount);
      if (cents === null || cents === 0) {
        setError("Informe um valor maior que zero.");
        return;
      }
      updates.amount_cents = cents;
    }
    if (commonType && categoryId !== MIXED) {
      updates.category_id = categoryId === NONE ? null : categoryId || null;
    }
    if (accountId !== MIXED) {
      updates.account_id = accountId === NONE ? null : accountId || null;
    }
    if (commonType === "despesa" && methodId !== MIXED) {
      updates.method_id = methodId === NONE ? null : methodId || null;
    }
    if (status) updates.status = status;

    if (Object.keys(updates).length === 0) {
      setError("Altere pelo menos um campo para aplicar aos selecionados.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/transactions/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: transactions.map((tx) => tx.id),
          ...updates,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível atualizar os lançamentos.");
        return;
      }
      onClose();
      onSaved?.();
      router.refresh();
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  const count = transactions.length;
  const typeLabel =
    commonType === "receita" ? "receitas" : commonType === "despesa" ? "despesas" : "lançamentos";
  const currentCategoryName = transactions[0]?.category_name ?? "Categoria atual";
  const currentAccountName = transactions[0]?.account_name ?? "Conta atual";
  const currentMethodName = transactions[0]?.method_name ?? "Forma atual";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Editar selecionados"
      description={`${count} ${typeLabel} selecionado${count === 1 ? "" : "s"}. Altere só o que quiser aplicar a todos.`}
    >
      <form className="space-y-4" onSubmit={submit}>
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-[11px] leading-relaxed text-sky-800">
          Campos com <strong>“Múltiplos valores”</strong> ficam como estão. Se você escolher um
          valor, ele será aplicado a todos os selecionados.
        </div>

        <Field label="Valor">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
              R$
            </span>
            <input
              className="input pl-11"
              inputMode="decimal"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                setAmountTouched(true);
              }}
              placeholder={amountMixed ? "Múltiplos valores" : "0,00"}
            />
          </div>
        </Field>

        {commonType ? (
          <Field label="Categoria">
            <select
              className="select"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              {categoryMixed ? <option value={MIXED}>Múltiplos valores</option> : null}
              {categoryMissing ? <option value={categoryId}>{currentCategoryName}</option> : null}
              <option value={NONE}>Sem categoria</option>
              {typeCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <p className="text-[11px] leading-relaxed text-slate-500">
            Para alterar categoria, selecione lançamentos do mesmo tipo (só receitas ou só
            despesas).
          </p>
        )}

        <Field label="Conta">
          <select
            className="select"
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
          >
            {accountMixed ? <option value={MIXED}>Múltiplos valores</option> : null}
            {accountMissing ? <option value={accountId}>{currentAccountName}</option> : null}
            <option value={NONE}>Sem conta</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </Field>

        {commonType === "despesa" ? (
          <Field label="Forma de pagamento">
            <select
              className="select"
              value={methodId}
              onChange={(event) => setMethodId(event.target.value)}
            >
              {methodMixed ? <option value={MIXED}>Múltiplos valores</option> : null}
              {methodMissing ? <option value={methodId}>{currentMethodName}</option> : null}
              <option value={NONE}>Sem forma</option>
              {availableMethods.map((method) => (
                <option key={method.id} value={method.id}>
                  {method.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}

        <Field label="Status">
          <select
            className="select"
            value={status}
            onChange={(event) => setStatus(event.target.value as "" | TxStatus)}
          >
            {statusMixed ? <option value="">Múltiplos valores</option> : null}
            <option value="confirmado">Confirmado</option>
            <option value="previsto">Previsto</option>
          </select>
        </Field>

        {error ? (
          <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving || count === 0} className="min-w-[140px]">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Aplicar a {count}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
