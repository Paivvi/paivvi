"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Loader2,
  Pencil,
  ReceiptText,
  Settings2,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Modal } from "@/components/ui";
import { TransactionModal } from "@/components/transaction-modal";
import { addMonths, formatBR, monthLabelLong } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { isCashMethod } from "@/lib/payment-methods";
import type {
  Account,
  CardOverview,
  Category,
  PaymentMethod,
  TransactionView,
} from "@/lib/types";

type CardGroup = {
  methodId: string;
  methodName: string;
  items: TransactionView[];
};

export function CardsClient({
  overview,
  categories,
  accounts,
  methods,
}: {
  overview: CardOverview;
  categories: Category[];
  accounts: Account[];
  methods: PaymentMethod[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [configMethod, setConfigMethod] = useState<PaymentMethod | null>(null);
  const [configClosing, setConfigClosing] = useState("");
  const [configDue, setConfigDue] = useState("");
  const [configBusy, setConfigBusy] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [editing, setEditing] = useState<TransactionView | null>(null);

  function goMonth(month: string) {
    router.push(`/cartoes?mes=${month}`);
  }

  async function togglePaid(methodId: string, paid: boolean) {
    const card = overview.cards.find((item) => item.method.id === methodId);
    const label = card?.method.name ?? "este cartão";
    const message = paid
      ? `Marcar a fatura de ${label} com vencimento em ${monthLabelLong(overview.month)} como paga?\n\nOs lançamentos previstos deste cartão na fatura serão confirmados.`
      : `Desmarcar a fatura de ${label} com vencimento em ${monthLabelLong(overview.month)} como paga? Os lançamentos já confirmados continuam confirmados.`;
    if (!window.confirm(message)) return;

    setBusy(methodId);
    setError(null);
    try {
      const res = await fetch("/api/cards/paid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ methodId, month: overview.month, paid }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Não foi possível atualizar a fatura.");
        return;
      }
      router.refresh();
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleCard(method: PaymentMethod) {
    if (isCashMethod(method)) {
      setError("A forma À vista é obrigatória e não pode ser configurada como cartão.");
      return;
    }
    setBusy(method.id);
    setError(null);
    try {
      const res = await fetch(`/api/methods/${method.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_credit_card: !method.is_credit_card }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Não foi possível salvar.");
        return;
      }
      router.refresh();
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  function openConfig(method: PaymentMethod) {
    setConfigMethod(method);
    setConfigClosing(method.closing_day ? String(method.closing_day) : "");
    setConfigDue(method.due_day ? String(method.due_day) : "");
    setConfigError(null);
  }

  async function saveConfig() {
    if (!configMethod) return;
    setConfigBusy(true);
    setConfigError(null);
    try {
      const res = await fetch(`/api/methods/${configMethod.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          closing_day: configClosing ? Number(configClosing) : null,
          due_day: configDue ? Number(configDue) : null,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setConfigError(data.error ?? "Não foi possível salvar.");
        return;
      }
      setConfigMethod(null);
      router.refresh();
    } catch {
      setConfigError("Falha de conexão. Tente novamente.");
    } finally {
      setConfigBusy(false);
    }
  }

  const groupMap = new Map<string, CardGroup>();
  for (const tx of overview.transactions) {
    const key = tx.method_id ?? "sem";
    const group = groupMap.get(key);
    if (group) {
      group.items.push(tx);
    } else {
      groupMap.set(key, {
        methodId: key,
        methodName: tx.method_name ?? "Sem cartão",
        items: [tx],
      });
    }
  }

  const cardOrder = new Map(
    overview.cards.map((card, index) => [card.method.id, index])
  );
  const groups = Array.from(groupMap.values())
    .map((group) => ({
      ...group,
      items: [...group.items].sort(
        (a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at)
      ),
      total: group.items.reduce((acc, tx) => acc + tx.amount_cents, 0),
    }))
    .sort((a, b) => {
      const aIndex = cardOrder.get(a.methodId) ?? Number.MAX_SAFE_INTEGER;
      const bIndex = cardOrder.get(b.methodId) ?? Number.MAX_SAFE_INTEGER;
      return aIndex - bIndex || a.methodName.localeCompare(b.methodName);
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
            Faturas
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Cartões</h1>
          <p className="mt-1 text-sm text-slate-500">
            Faturas com vencimento em {monthLabelLong(overview.month)} ·{" "}
            {formatBRL(overview.total)} no total
            {overview.previsto > 0 ? ` · ${formatBRL(overview.previsto)} previsto` : ""}
          </p>
        </div>

        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-0.5 rounded-xl border border-brand-100 bg-white p-1 shadow-sm sm:w-auto">
          <button
            type="button"
            onClick={() => goMonth(addMonths(overview.month, -1))}
            className="flex h-10 items-center justify-start rounded-lg px-3 text-slate-500 transition hover:bg-brand-50 hover:text-brand-800"
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="month"
            value={overview.month}
            onChange={(event) => event.target.value && goMonth(event.target.value)}
            className="w-[150px] rounded-lg border-0 bg-transparent px-1 py-1 text-center text-xs font-semibold text-slate-700 outline-none"
            aria-label="Mês de vencimento da fatura"
          />
          <button
            type="button"
            onClick={() => goMonth(addMonths(overview.month, 1))}
            className="flex h-10 items-center justify-end rounded-lg px-3 text-slate-500 transition hover:bg-brand-50 hover:text-brand-800"
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
          {error}
        </div>
      ) : null}

      {overview.cards.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CreditCard className="h-10 w-10" />}
            title="Nenhum cartão configurado"
            description="Marque abaixo quais formas de pagamento são cartões de crédito para acompanhar as faturas."
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {overview.cards.map((card) => (
            <Card key={card.method.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <CreditCard className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {card.method.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {card.count} lançamento{card.count === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>
                <Badge tone={card.paidAt ? "brand" : "amber"}>
                  {card.paidAt ? "Paga" : "Em aberto"}
                </Badge>
              </div>

              <p className="mt-3 text-xl font-semibold tracking-tight text-slate-900">
                {formatBRL(card.total)}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                <span>Confirmado {formatBRL(card.confirmed)}</span>
                <span>Previsto {formatBRL(card.previsto)}</span>
              </div>
              <button
                type="button"
                onClick={() => openConfig(card.method)}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline"
              >
                <Settings2 className="h-3 w-3" />
                {card.method.closing_day || card.method.due_day
                  ? [
                      card.method.closing_day ? `fecha dia ${card.method.closing_day}` : null,
                      card.method.due_day ? `vence dia ${card.method.due_day}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "Configurar fechamento e vencimento"}
              </button>

              <div className="mt-3 flex items-center gap-2">
                <Button
                  variant={card.paidAt ? "secondary" : "primary"}
                  size="sm"
                  onClick={() => togglePaid(card.method.id, !card.paidAt)}
                  disabled={busy === card.method.id || (card.count === 0 && !card.paidAt)}
                  className="flex-1"
                >
                  {busy === card.method.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : card.paidAt ? (
                    <ReceiptText className="h-3.5 w-3.5" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  {card.paidAt ? "Desmarcar paga" : "Marcar como paga"}
                </Button>
              </div>
              {card.paidAt ? (
                <p className="mt-1.5 text-[10px] text-slate-500">
                  Paga em {formatBR(card.paidAt.slice(0, 10))}
                </p>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {overview.transactions.length > 0 ? (
        <Card className="overflow-hidden">
          <CardHeader
            title="Lançamentos dos cartões"
            subtitle={`Despesas da fatura com vencimento em ${monthLabelLong(overview.month)} · agrupadas por cartão e ordenadas pela data da compra`}
            action={<Badge tone="brand">{overview.transactions.length}</Badge>}
          />
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y border-slate-100 text-left text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3 font-medium">Data</th>
                  <th className="px-3 py-3 font-medium">Descrição</th>
                  <th className="px-3 py-3 font-medium">Categoria</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Valor</th>
                  <th className="px-3 py-3 text-right font-medium">Editar</th>
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.methodId} className="divide-y divide-slate-100">
                  <tr className="bg-slate-50/80">
                    <td colSpan={6} className="px-5 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                          <CreditCard className="h-3.5 w-3.5 text-brand-700" />
                          {group.methodName}
                          <span className="font-normal text-slate-500">
                            · {group.items.length} lançamento
                            {group.items.length === 1 ? "" : "s"}
                          </span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-700">
                          {formatBRL(group.total)}
                        </span>
                      </div>
                    </td>
                  </tr>
                  {group.items.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                        {formatBR(tx.date)}
                      </td>
                      <td className="max-w-[280px] truncate px-3 py-3 font-medium text-slate-800">
                        {tx.description || tx.category_name || "Despesa"}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-500">
                        {tx.category_name ?? "—"}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={tx.status === "confirmado" ? "brand" : "amber"}>
                          {tx.status === "confirmado" ? "Confirmado" : "Previsto"}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-slate-900">
                        {formatBRL(tx.amount_cents)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar ${tx.description || "lançamento"}`}
                          onClick={() => setEditing(tx)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          <div className="divide-y divide-slate-100 md:hidden">
            {groups.map((group) => (
              <div key={group.methodId}>
                <div className="flex items-center justify-between gap-2 bg-slate-50/80 px-4 py-2">
                  <span className="inline-flex min-w-0 items-center gap-2 text-[11px] font-semibold text-slate-700">
                    <CreditCard className="h-3.5 w-3.5 shrink-0 text-brand-700" />
                    <span className="truncate">{group.methodName}</span>
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-slate-700">
                    {formatBRL(group.total)}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100">
                  {group.items.map((tx) => (
                    <li key={tx.id} className="flex items-start gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {tx.description || tx.category_name || "Despesa"}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {formatBR(tx.date)} · {tx.category_name ?? "Sem categoria"}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-slate-900">
                          {formatBRL(tx.amount_cents)}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {tx.status === "confirmado" ? "Confirmado" : "Previsto"}
                        </p>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="ml-auto mt-0.5 h-8 w-8"
                          aria-label={`Editar ${tx.description || "lançamento"}`}
                          onClick={() => setEditing(tx)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Quais formas são cartões?"
          subtitle="Ative uma vez para acompanhar a fatura e marcar como paga"
          action={<Settings2 className="h-4 w-4 text-slate-500" />}
        />
        <ul className="divide-y divide-slate-100 px-5 pb-4">
          {methods.map((method) => (
            <li key={method.id} className="flex items-center gap-3 py-2.5">
              <CreditCard
                className={`h-4 w-4 shrink-0 ${
                  method.is_credit_card ? "text-brand-600" : "text-slate-400"
                }`}
              />
              <span className="min-w-0 flex-1 truncate text-sm text-slate-700">
                {method.name}
                {method.is_credit_card ? (
                  <span className="block text-[10px] text-slate-500">
                    {method.closing_day || method.due_day
                      ? [
                          method.closing_day ? `fecha dia ${method.closing_day}` : null,
                          method.due_day ? `vence dia ${method.due_day}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : "sem fechamento configurado"}
                  </span>
                ) : null}
              </span>
              {method.is_credit_card ? (
                <button
                  type="button"
                  onClick={() => openConfig(method)}
                  className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-50"
                >
                  Ajustar
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => toggleCard(method)}
                disabled={busy === method.id || isCashMethod(method)}
                className={`inline-flex min-w-[92px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                  method.is_credit_card
                    ? "bg-brand-500 text-brand-950"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
                aria-pressed={Boolean(method.is_credit_card)}
              >
                {busy === method.id ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : method.is_credit_card ? (
                  <Check className="h-3 w-3" />
                ) : null}
                {isCashMethod(method)
                  ? "Obrigatória"
                  : method.is_credit_card
                    ? "Cartão"
                    : "Ativar"}
              </button>
            </li>
          ))}
          {methods.length === 0 ? (
            <li className="py-6 text-center text-xs text-slate-500">
              Nenhuma forma cadastrada. Crie em Contas.
            </li>
          ) : null}
        </ul>
      </Card>

      {groups.length > 0 ? (
        <p className="px-1 text-[11px] leading-relaxed text-slate-500">
          A tela mostra as faturas pelo mês de pagamento. Compras até o fechamento entram na fatura
          do mês; depois dele, vão para a fatura seguinte. Ex.: fecha dia 25 e vence dia 1 — a
          fatura que vence em dezembro reúne as compras de 26 de outubro a 25 de novembro. Ao
          marcar como paga, os previstos daquela fatura são confirmados.
        </p>
      ) : null}

      <Modal
        open={Boolean(configMethod)}
        onClose={() => {
          if (!configBusy) setConfigMethod(null);
        }}
        title="Fechamento e vencimento"
        description={
          configMethod
            ? `Configure a fatura de ${configMethod.name}. Ex.: fecha dia 13 e paga dia 20.`
            : undefined
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Dia de fechamento">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                value={configClosing}
                onChange={(event) => setConfigClosing(event.target.value)}
                placeholder="Ex.: 13"
              />
            </Field>
            <Field label="Dia de pagamento">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                value={configDue}
                onChange={(event) => setConfigDue(event.target.value)}
                placeholder="Ex.: 20"
              />
            </Field>
          </div>
          <p className="rounded-xl border border-brand-100 bg-brand-50 px-3 py-2 text-[11px] leading-relaxed text-brand-900">
            Compra até o dia {configClosing || "de fechamento"} entra na fatura do mês. Depois
            disso, entra na fatura seguinte. O vencimento é no mês da fatura (ou no seguinte, se o
            dia de pagamento for menor que o de fechamento).
          </p>
          {configError ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {configError}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setConfigMethod(null)}
              disabled={configBusy}
            >
              Cancelar
            </Button>
            <Button onClick={saveConfig} disabled={configBusy}>
              {configBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Salvar
            </Button>
          </div>
        </div>
      </Modal>

      <TransactionModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        categories={categories}
        accounts={accounts}
        methods={methods}
        initial={editing}
      />
    </div>
  );
}
