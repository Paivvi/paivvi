"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownCircle, ArrowUpCircle, Loader2 } from "lucide-react";
import { Modal, Button, Field } from "@/components/ui";
import { cardInvoiceFor, cardInvoiceLabel } from "@/lib/cards";
import { formatBR, todayISO } from "@/lib/dates";
import { centsToInput, parseMoneyToCents } from "@/lib/money";
import { defaultExpenseMethodId, expenseMethods } from "@/lib/payment-methods";
import type { Account, Category, PaymentMethod, TransactionRow, TxStatus, TxType } from "@/lib/types";

export function TransactionModal({
  open,
  onClose,
  categories,
  accounts,
  methods,
  initial,
  initialType,
}: {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  accounts: Account[];
  methods: PaymentMethod[];
  initial?: TransactionRow | null;
  initialType?: TxType;
}) {
  const router = useRouter();
  const [type, setType] = useState<TxType>("despesa");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [methodId, setMethodId] = useState("");
  const [status, setStatus] = useState<TxStatus>("confirmado");
  const [installments, setInstallments] = useState(1);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial) {
      setType(initial.type);
      setAmount(centsToInput(initial.amount_cents));
      setDate(initial.date);
      setDescription(initial.description);
      setCategoryId(initial.category_id ?? "");
      setAccountId(initial.account_id ?? "");
      setMethodId(initial.type === "receita" ? "" : (initial.method_id ?? ""));
      setStatus(initial.status);
      setInstallments(1);
      setNotes(initial.notes ?? "");
    } else {
      const nextType = initialType ?? "despesa";
      setType(nextType);
      setAmount("");
      setDate(todayISO());
      setDescription("");
      setCategoryId("");
      setAccountId("");
      setMethodId(nextType === "despesa" ? defaultExpenseMethodId(methods) : "");
      setStatus("confirmado");
      setInstallments(1);
      setNotes("");
    }
  }, [open, initial, initialType, methods]);

  const typeCategories = categories.filter((category) => category.type === type);
  const availableMethods = expenseMethods(methods, initial?.method_id ?? methodId);
  const selectedMethod = type === "despesa"
    ? availableMethods.find((method) => method.id === methodId)
    : null;
  const cardInvoice =
    selectedMethod && selectedMethod.is_credit_card === 1
      ? cardInvoiceFor(date, selectedMethod)
      : null;
  const isCreditCard = selectedMethod?.is_credit_card === 1;
  const canInstallment = !initial && type === "despesa" && isCreditCard;
  const totalCents = parseMoneyToCents(amount);
  const installmentBase =
    canInstallment && installments > 1 && totalCents !== null && totalCents > 0
      ? Math.floor(totalCents / installments)
      : null;
  const installmentExtra =
    canInstallment && installments > 1 && totalCents !== null && totalCents > 0
      ? totalCents - (installmentBase ?? 0) * installments
      : 0;

  function changeType(next: TxType) {
    setType(next);
    if (next === "receita") {
      setMethodId("");
      setInstallments(1);
    } else {
      setMethodId((current) => current || defaultExpenseMethodId(methods));
    }
    const current = categories.find((category) => category.id === categoryId);
    if (current && current.type !== next) setCategoryId("");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const cents = parseMoneyToCents(amount);
    if (cents === null || cents <= 0) {
      setError("Informe um valor maior que zero.");
      return;
    }
    if (!initial) {
      if (!description.trim()) {
        setError("Informe a descrição.");
        return;
      }
      if (!accountId) {
        setError("Escolha a conta.");
        return;
      }
      if (type === "despesa" && !methodId) {
        setError("Escolha a forma de pagamento.");
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(initial ? `/api/transactions/${initial.id}` : "/api/transactions", {
        method: initial ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          amount: centsToInput(cents),
          date,
          description: description.trim(),
          category_id: categoryId || null,
          account_id: accountId || null,
          method_id: type === "despesa" ? methodId || null : null,
          status,
          notes,
          ...(canInstallment && installments > 1 ? { installments } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível salvar.");
        return;
      }
      onClose();
      router.refresh();
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? "Editar lançamento" : "Novo lançamento"}
      description={
        initial
          ? "Atualize os dados e salve."
          : "Registre uma receita ou despesa em poucos segundos."
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => changeType("despesa")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
              type === "despesa" ? "bg-white text-rose-600 shadow-sm" : "text-slate-500"
            }`}
          >
            <ArrowDownCircle className="h-4 w-4" /> Despesa
          </button>
          <button
            type="button"
            onClick={() => changeType("receita")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
              type === "receita" ? "bg-white text-brand-600 shadow-sm" : "text-slate-500"
            }`}
          >
            <ArrowUpCircle className="h-4 w-4" /> Receita
          </button>
        </div>

        <Field label="Valor">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-slate-500">
              R$
            </span>
            <input
              className={`input h-14 pl-12 text-2xl font-semibold ${
                type === "receita" ? "text-brand-600" : "text-slate-900"
              }`}
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0,00"
              autoFocus
              required
            />
          </div>
        </Field>

        <Field label="Descrição">
          <input
            className="input"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ex.: mercado, pix para João, salário"
            required={!initial}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Data" className="min-w-0">
            <input
              className="input w-full min-w-0 text-base"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </Field>
          <Field label="Status" className="min-w-0">
            <select
              className="select min-w-0"
              value={status}
              onChange={(event) => setStatus(event.target.value as TxStatus)}
            >
              <option value="confirmado">Confirmado</option>
              <option value="previsto">Previsto</option>
            </select>
          </Field>
        </div>

        <Field label="Categoria">
          <select
            className="select"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Sem categoria</option>
            {typeCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>

        <div className={`grid gap-3 ${type === "despesa" ? "grid-cols-2" : "grid-cols-1"}`}>
          <Field label="Conta">
            <select
              className="select"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              required={!initial}
            >
              <option value="">Sem conta</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </Field>
          {type === "despesa" ? (
            <Field label="Forma de pagamento">
              <select
                className="select"
                value={methodId}
                onChange={(event) => {
                  const next = event.target.value;
                  setMethodId(next);
                  const nextMethod = availableMethods.find((method) => method.id === next);
                  if (nextMethod?.is_credit_card !== 1) setInstallments(1);
                }}
                required={!initial}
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

        {canInstallment ? (
          <Field label="Parcelas">
            <select
              className="select"
              value={String(installments)}
              onChange={(event) => setInstallments(Number(event.target.value) || 1)}
            >
              {Array.from({ length: 24 }, (_, index) => index + 1).map((count) => (
                <option key={count} value={count}>
                  {count}x
                </option>
              ))}
            </select>
            {installments > 1 ? (
              <p className="mt-1 text-[11px] text-slate-500">
                {installmentBase !== null
                  ? (() => {
                      const first = installmentBase + (installmentExtra > 0 ? 1 : 0);
                      const rest = installmentBase;
                      if (installmentExtra > 0 && first !== rest) {
                        return `${installmentExtra}x de R$ ${centsToInput(first)} e ${installments - installmentExtra}x de R$ ${centsToInput(rest)} (total R$ ${centsToInput(totalCents ?? 0)}).`;
                      }
                      return `${installments}x de R$ ${centsToInput(rest)} (total R$ ${centsToInput(totalCents ?? 0)}).`;
                    })()
                  : "Informe o valor total para ver o valor de cada parcela."}
                {" "}A 1ª parcela usa a data e o status informados; as próximas entram como previsto.
                Quando sobra centavo, as primeiras parcelas ficam com o valor maior.
              </p>
            ) : null}
          </Field>
        ) : null}

        {cardInvoice ? (
          <div className="rounded-xl border border-brand-100 bg-brand-50 px-3 py-2.5 text-[11px] leading-relaxed text-brand-900">
            <span className="font-semibold">
              Fatura de {cardInvoiceLabel(cardInvoice.invoiceMonth)}
            </span>
            {cardInvoice.dueDate ? <> · vence em {formatBR(cardInvoice.dueDate)}</> : null}
            <span className="block text-brand-800/80">
              A data da compra fica salva. Nas listas e no painel, esta despesa aparece no
              vencimento da fatura.
            </span>
          </div>
        ) : null}

        <Field label="Observações (opcional)">
          <textarea
            className="input min-h-[70px] py-2"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Algum detalhe para lembrar depois"
          />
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
          <Button type="submit" disabled={saving} className="min-w-[120px]">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {initial ? "Salvar" : "Adicionar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
