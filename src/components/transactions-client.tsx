"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  ChevronRight,
  CreditCard,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { BulkEditModal } from "@/components/bulk-edit-modal";
import { TransactionModal } from "@/components/transaction-modal";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { formatBR, monthLabelLong } from "@/lib/dates";
import type {
  Account,
  Category,
  CompactTransaction,
  PaymentMethod,
  TransactionRow,
  TxType,
} from "@/lib/types";

const MAX_BULK = 200;

type CardGroupItem = {
  kind: "card";
  id: string;
  name: string;
  items: TransactionRow[];
  total: number;
};

type DisplayItem = { kind: "tx"; tx: TransactionRow } | CardGroupItem;

function displayDateOf(tx: TransactionRow): string {
  return tx.display_date ?? tx.date;
}

function isCardShifted(tx: TransactionRow): boolean {
  return tx.type === "despesa" && Boolean(tx.display_date) && tx.display_date !== tx.date;
}

function RoundedCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onChange();
      }}
      className={cn(
        "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition",
        checked
          ? "border-brand-500 bg-brand-500 text-white"
          : "border-slate-300 bg-white text-transparent hover:border-brand-400"
      )}
    >
      <Check className="h-3.5 w-3.5" strokeWidth={3} />
    </button>
  );
}

export function TransactionsClient({
  transactions,
  categories,
  accounts,
  methods,
  lookupCategories,
  lookupAccounts,
  lookupMethods,
  months,
  initialMonth,
  initialOpen,
  initialStatus,
  fixedType,
}: {
  transactions: CompactTransaction[];
  categories: Category[];
  accounts: Account[];
  methods: PaymentMethod[];
  lookupCategories: Category[];
  lookupAccounts: Account[];
  lookupMethods: PaymentMethod[];
  months: string[];
  initialMonth: string;
  initialOpen: boolean;
  initialStatus: string;
  fixedType?: TxType;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState(initialMonth);
  const [type, setType] = useState<"" | TxType>(fixedType ?? "");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [visible, setVisible] = useState(60);
  const [open, setOpen] = useState(initialOpen);
  const [editing, setEditing] = useState<TransactionRow | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);

  const rows = useMemo(() => {
    return transactions.map(
      ([
        id,
        rowType,
        date,
        amountCents,
        description,
        categoryIndex,
        accountIndex,
        methodIndex,
        rowStatus,
        notes,
        displayDate,
      ]): TransactionRow => {
        const category = categoryIndex >= 0 ? lookupCategories[categoryIndex] : undefined;
        const account = accountIndex >= 0 ? lookupAccounts[accountIndex] : undefined;
        const method = methodIndex >= 0 ? lookupMethods[methodIndex] : undefined;
        return {
          id,
          type: rowType === 1 ? "receita" : "despesa",
          date,
          display_date: displayDate || date,
          amount_cents: amountCents,
          description,
          category_id: category?.id ?? null,
          account_id: account?.id ?? null,
          method_id: method?.id ?? null,
          status: rowStatus === 1 ? "confirmado" : "previsto",
          invoice_month: null,
          due_date: null,
          notes,
          category_name: category?.name ?? null,
          category_color: category?.color ?? null,
          account_name: account?.name ?? null,
          method_name: method?.name ?? null,
        };
      }
    );
  }, [transactions, lookupCategories, lookupAccounts, lookupMethods]);

  useEffect(() => {
    setVisible(60);
    setSelected(new Set());
    setExpandedCards(new Set());
  }, [query, month, type, category, status, fixedType]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const activeType = fixedType ?? type;
    const result = rows.filter((tx) => {
      if (month && displayDateOf(tx).slice(0, 7) !== month) return false;
      if (activeType && tx.type !== activeType) return false;
      if (category && tx.category_id !== category) return false;
      if (status && tx.status !== status) return false;
      if (needle) {
        const haystack =
          `${tx.description} ${tx.category_name ?? ""} ${tx.account_name ?? ""} ${tx.method_name ?? ""}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
    // Receitas/Despesas: dia crescente facilita achar as contas do mês.
    if (fixedType) {
      result.sort(
        (a, b) =>
          displayDateOf(a).localeCompare(displayDateOf(b)) ||
          (a.description || a.category_name || "").localeCompare(
            b.description || b.category_name || "",
            "pt-BR"
          )
      );
    }
    return result;
  }, [rows, query, month, type, category, status, fixedType]);

  const excludedAccountIds = useMemo(
    () =>
      new Set(
        lookupAccounts
          .filter((account) => account.include_in_total === 0)
          .map((account) => account.id)
      ),
    [lookupAccounts]
  );

  const isExcludedAccount = useCallback(
    (tx: TransactionRow) =>
      Boolean(tx.account_id && excludedAccountIds.has(tx.account_id)),
    [excludedAccountIds]
  );

  const totals = useMemo(() => {
    let receitas = 0;
    let despesas = 0;
    let excludedCount = 0;
    for (const tx of filtered) {
      if (isExcludedAccount(tx)) {
        excludedCount += 1;
        continue;
      }
      if (tx.type === "receita") receitas += tx.amount_cents;
      else despesas += tx.amount_cents;
    }
    return { receitas, despesas, excludedCount };
  }, [filtered, isExcludedAccount]);

  const cardMethodIds = useMemo(
    () => new Set(lookupMethods.filter((method) => method.is_credit_card === 1).map((method) => method.id)),
    [lookupMethods]
  );

  const allDisplayItems = useMemo<DisplayItem[]>(() => {
    if (fixedType !== "despesa") return filtered.map((tx) => ({ kind: "tx", tx }));

    const result: DisplayItem[] = [];
    const groups = new Map<string, CardGroupItem>();
    for (const tx of filtered) {
      if (tx.type !== "despesa" || !tx.method_id || !cardMethodIds.has(tx.method_id)) {
        result.push({ kind: "tx", tx });
        continue;
      }
      let group = groups.get(tx.method_id);
      if (!group) {
        group = {
          kind: "card",
          id: tx.method_id,
          name: tx.method_name ?? "Cartão",
          items: [],
          total: 0,
        };
        groups.set(tx.method_id, group);
        result.push(group);
      }
      group.items.push(tx);
      group.total += tx.amount_cents;
    }
    return result;
  }, [filtered, fixedType, cardMethodIds]);

  const displayItems = useMemo(() => allDisplayItems.slice(0, visible), [allDisplayItems, visible]);

  const visibleTxIds = useMemo(
    () =>
      displayItems.flatMap((item) =>
        item.kind === "card" ? item.items.map((tx) => tx.id) : [item.tx.id]
      ),
    [displayItems]
  );

  const hasFilters = Boolean(
    query || (month && month !== initialMonth) || (!fixedType && type) || category || status
  );
  const selectedRows = useMemo(
    () => rows.filter((tx) => selected.has(tx.id)),
    [rows, selected]
  );
  const allVisibleSelected =
    visibleTxIds.length > 0 && visibleTxIds.every((id) => selected.has(id));

  function clearFilters() {
    setQuery("");
    setMonth(fixedType ? initialMonth : "");
    setType(fixedType ?? "");
    setCategory("");
    setStatus("");
  }

  function openNew() {
    setEditing(null);
    setOpen(true);
  }

  function openEdit(tx: TransactionRow) {
    setEditing(tx);
    setOpen(true);
  }

  async function remove(tx: TransactionRow) {
    const label = tx.description || tx.category_name || "este lançamento";
    if (!window.confirm(`Excluir "${label}"? Essa ação não pode ser desfeita.`)) return;
    setDeleting(tx.id);
    try {
      const res = await fetch(`/api/transactions/${tx.id}`, { method: "DELETE" });
      if (res.ok) router.refresh();
      else window.alert("Não foi possível excluir.");
    } finally {
      setDeleting(null);
    }
  }

  function toggleSelectMode() {
    setSelectMode((current) => !current);
    setSelected(new Set());
    setBulkOpen(false);
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
        return next;
      }
      if (next.size >= MAX_BULK) {
        window.alert(`Você pode editar até ${MAX_BULK} lançamentos por vez.`);
        return current;
      }
      next.add(id);
      return next;
    });
  }

  function toggleCard(id: string) {
    setExpandedCards((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectedMany(ids: string[]) {
    setSelected((current) => {
      const next = new Set(current);
      if (ids.length > 0 && ids.every((id) => next.has(id))) {
        for (const id of ids) next.delete(id);
        return next;
      }
      for (const id of ids) {
        if (next.has(id)) continue;
        if (next.size >= MAX_BULK) {
          window.alert(`Você pode editar até ${MAX_BULK} lançamentos por vez.`);
          return current;
        }
        next.add(id);
      }
      return next;
    });
  }

  function selectAllVisible() {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of visibleTxIds) {
        if (next.size >= MAX_BULK) break;
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelected((current) => {
        const next = new Set(current);
        for (const id of visibleTxIds) next.delete(id);
        return next;
      });
      return;
    }
    selectAllVisible();
  }

  function clearSelected() {
    setSelected(new Set());
  }

  const despesas = categories.filter((item) => item.type === "despesa");
  const receitas = categories.filter((item) => item.type === "receita");
  const showDespesas = fixedType !== "receita";
  const showReceitas = fixedType !== "despesa";
  const pageTitle =
    fixedType === "receita" ? "Receitas" : fixedType === "despesa" ? "Despesas" : "Lançamentos";
  const pageNoun =
    fixedType === "receita" ? "receitas" : fixedType === "despesa" ? "despesas" : "lançamentos";
  const listNoun = fixedType === "despesa" ? "linhas" : pageNoun;
  const newLabel =
    fixedType === "receita"
      ? "Nova receita"
      : fixedType === "despesa"
        ? "Nova despesa"
        : "Novo lançamento";

  function renderDesktopRow(tx: TransactionRow, nested = false, id?: string) {
    return (
      <tr
        key={tx.id}
        id={id}
        className={cn(
          "group transition hover:bg-slate-50/70",
          nested && "bg-white/60",
          selectMode && selected.has(tx.id) && "bg-brand-50/60"
        )}
      >
        <td className={cn("px-3 py-3", nested && "border-l-2 border-brand-100 pl-6")}>
          {selectMode ? (
            <RoundedCheckbox
              checked={selected.has(tx.id)}
              onChange={() => toggleSelected(tx.id)}
              label={`Selecionar ${tx.description || tx.category_name || "lançamento"}`}
            />
          ) : null}
        </td>
        <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
          <span className="block">{formatBR(displayDateOf(tx))}</span>
          {isCardShifted(tx) ? (
            <span className="block text-[10px] text-slate-400">compra {formatBR(tx.date)}</span>
          ) : null}
        </td>
        <td className="px-3 py-3">
          <div className="flex items-center gap-2">
            {tx.type === "receita" ? (
              <ArrowUpCircle className="h-4 w-4 shrink-0 text-brand-500" />
            ) : (
              <ArrowDownCircle className="h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span className="max-w-[260px] truncate font-medium text-slate-800">
              {tx.description || tx.category_name || "Lançamento"}
            </span>
          </div>
        </td>
        <td className="px-3 py-3">
          {tx.category_name ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: tx.category_color ?? "#94a3b8" }}
              />
              {tx.category_name}
            </span>
          ) : (
            <span className="text-xs text-slate-500">—</span>
          )}
        </td>
        <td className="px-3 py-3 text-xs text-slate-500">
          {tx.account_name ?? "—"}
          {isExcludedAccount(tx) ? " · fora do saldo" : ""}
          {tx.type === "despesa" && tx.method_name ? ` · ${tx.method_name}` : ""}
        </td>
        <td className="px-3 py-3">
          <Badge tone={tx.status === "confirmado" ? "brand" : "amber"}>
            {tx.status === "confirmado" ? "Confirmado" : "Previsto"}
          </Badge>
        </td>
        <td
          className={`whitespace-nowrap px-3 py-3 text-right font-semibold ${
            tx.type === "receita" ? "text-brand-600" : "text-slate-900"
          }`}
        >
          {tx.type === "receita" ? "+" : "−"} {formatBRL(tx.amount_cents)}
        </td>
        <td className="px-5 py-3">
          <div className="flex items-center justify-end gap-1 opacity-0 transition group-hover:opacity-100">
            <Button variant="ghost" size="icon" onClick={() => openEdit(tx)} aria-label="Editar">
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => remove(tx)}
              disabled={deleting === tx.id}
              aria-label="Excluir"
              className="text-rose-500 hover:bg-rose-50"
            >
              {deleting === tx.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </Button>
          </div>
        </td>
      </tr>
    );
  }

  function renderMobileRow(tx: TransactionRow, nested = false) {
    return (
      <li
        key={tx.id}
        className={cn(
          "p-4",
          nested && "border-l-2 border-brand-100 py-3 pl-6 pr-4",
          selectMode && selected.has(tx.id) && "bg-brand-50/60"
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            {selectMode ? (
              <RoundedCheckbox
                checked={selected.has(tx.id)}
                onChange={() => toggleSelected(tx.id)}
                label={`Selecionar ${tx.description || tx.category_name || "lançamento"}`}
              />
            ) : null}
            {tx.type === "receita" ? (
              <ArrowUpCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
            ) : (
              <ArrowDownCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-800">
                {tx.description || tx.category_name || "Lançamento"}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {formatBR(displayDateOf(tx))} · {tx.category_name ?? "Sem categoria"}
                {tx.account_name
                  ? ` · ${tx.account_name}${isExcludedAccount(tx) ? " (fora do saldo)" : ""}`
                  : ""}
              </p>
              {isCardShifted(tx) ? (
                <p className="mt-0.5 truncate text-[10px] text-slate-400">
                  Compra em {formatBR(tx.date)}
                  {tx.method_name ? ` · ${tx.method_name}` : ""}
                </p>
              ) : null}
            </div>
          </div>
          <span
            className={`shrink-0 text-sm font-semibold ${
              tx.type === "receita" ? "text-brand-600" : "text-slate-900"
            }`}
          >
            {tx.type === "receita" ? "+" : "−"} {formatBRL(tx.amount_cents)}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <Badge tone={tx.status === "confirmado" ? "brand" : "amber"}>
            {tx.status === "confirmado" ? "Confirmado" : "Previsto"}
          </Badge>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => openEdit(tx)}>
              <Pencil className="h-3.5 w-3.5" /> Editar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => remove(tx)}
              disabled={deleting === tx.id}
              className="text-rose-500"
            >
              {deleting === tx.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
            Movimentações
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{pageTitle}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {displayItems.length} de {allDisplayItems.length} {listNoun}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            variant="secondary"
            onClick={toggleSelectMode}
            disabled={!selectMode && allDisplayItems.length === 0}
            className="whitespace-nowrap"
          >
            <ListChecks className="h-4 w-4" />
            {selectMode ? "Cancelar" : "Selecionar"}
          </Button>
          <Button onClick={openNew} className="whitespace-nowrap">
            <Plus className="h-4 w-4" /> {newLabel}
          </Button>
        </div>
      </div>

      <Card className="p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              className="input pl-9"
              placeholder="Buscar descrição, categoria, conta..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <select className="select" value={month} onChange={(event) => setMonth(event.target.value)}>
            <option value="">Todos os meses</option>
            {months.map((item) => (
              <option key={item} value={item}>
                {monthLabelLong(item)}
              </option>
            ))}
          </select>
          {!fixedType ? (
            <select
              className="select"
              value={type}
              onChange={(event) => setType(event.target.value as "" | TxType)}
            >
              <option value="">Receitas e despesas</option>
              <option value="despesa">Só despesas</option>
              <option value="receita">Só receitas</option>
            </select>
          ) : null}
          <select
            className="select"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">Todas as categorias</option>
            {showDespesas ? (
              <optgroup label="Despesas">
                {despesas.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {showReceitas ? (
              <optgroup label="Receitas">
                {receitas.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
          <select className="select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Todos os status</option>
            <option value="confirmado">Confirmados</option>
            <option value="previsto">Previstos</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
          {fixedType ? (
            <span>
              Total de {pageNoun}:{" "}
              <strong className={fixedType === "receita" ? "text-brand-600" : "text-rose-600"}>
                {formatBRL(fixedType === "receita" ? totals.receitas : totals.despesas)}
              </strong>
            </span>
          ) : (
            <>
              <span>
                Resultado do filtro:{" "}
                <strong className={totals.receitas - totals.despesas >= 0 ? "text-brand-600" : "text-rose-600"}>
                  {formatBRL(totals.receitas - totals.despesas)}
                </strong>
              </span>
              <span>Receitas {formatBRL(totals.receitas)}</span>
              <span>Despesas {formatBRL(totals.despesas)}</span>
            </>
          )}
          {totals.excludedCount > 0 ? (
            <span className="text-[10px] text-slate-400">
              {totals.excludedCount} lançamento{totals.excludedCount === 1 ? "" : "s"} de
              conta{totals.excludedCount === 1 ? "" : "s"} fora do saldo geral não
              entra{totals.excludedCount === 1 ? "" : "m"} nos totais.
            </span>
          ) : null}
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto font-semibold text-brand-700 hover:underline"
            >
              Limpar filtros
            </button>
          ) : null}
        </div>
      </Card>

      {selectMode ? (
        <Card className="p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">
              {selected.size} selecionado{selected.size === 1 ? "" : "s"}
            </span>
            <span className="text-[11px] text-slate-500">
              Marque os lançamentos para editar vários de uma vez.
            </span>
            <span className="text-[10px] text-slate-400">Máx. {MAX_BULK}</span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={toggleSelectAllVisible}
                disabled={visibleTxIds.length === 0}
              >
                {allVisibleSelected ? "Desmarcar visíveis" : "Selecionar visíveis"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearSelected}
                disabled={selected.size === 0}
              >
                Limpar
              </Button>
              <Button
                size="sm"
                onClick={() => setBulkOpen(true)}
                disabled={selected.size === 0}
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar selecionados
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {allDisplayItems.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Search className="h-9 w-9" />}
            title={`Nenhuma ${fixedType === "receita" ? "receita" : fixedType === "despesa" ? "despesa" : "lançamento"} encontrada`}
            description="Ajuste os filtros ou adicione um novo lançamento."
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Limpar filtros
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="w-10 px-3 py-3 font-medium">
                    {selectMode ? (
                      <RoundedCheckbox
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        label="Selecionar todos os visíveis"
                      />
                    ) : null}
                  </th>
                  <th className="px-5 py-3 font-medium">Data</th>
                  <th className="px-3 py-3 font-medium">Descrição</th>
                  <th className="px-3 py-3 font-medium">Categoria</th>
                  <th className="px-3 py-3 font-medium">Conta</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 text-right font-medium">Valor</th>
                  <th className="px-5 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayItems.map((item) => {
                  if (item.kind === "tx") return renderDesktopRow(item.tx);

                  const expanded = expandedCards.has(item.id);
                  const nestedIds = item.items.map((tx) => tx.id);
                  const allNestedSelected = nestedIds.every((id) => selected.has(id));
                  return (
                    <Fragment key={item.id}>
                      <tr className="bg-slate-50/80">
                        <td colSpan={8} className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            {selectMode ? (
                              <RoundedCheckbox
                                checked={allNestedSelected}
                                onChange={() => toggleSelectedMany(nestedIds)}
                                label={`Selecionar todos os lançamentos de ${item.name}`}
                              />
                            ) : null}
                            <button
                              type="button"
                              onClick={() => toggleCard(item.id)}
                              aria-expanded={expanded}
                              aria-controls={`card-group-${item.id}-desktop`}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                              <ChevronRight
                                className={cn(
                                  "h-4 w-4 shrink-0 text-slate-500 transition-transform",
                                  expanded && "rotate-90"
                                )}
                              />
                              <CreditCard className="h-3.5 w-3.5 shrink-0 text-brand-700" />
                              <span className="truncate text-xs font-semibold text-slate-700">
                                {item.name}
                              </span>
                              <span className="shrink-0 text-[11px] text-slate-500">
                                · {item.items.length} {item.items.length === 1 ? "lançamento" : "lançamentos"}
                              </span>
                              <span className="ml-auto shrink-0 text-xs font-semibold text-slate-900">
                                − {formatBRL(item.total)}
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expanded
                        ? item.items.map((tx, index) =>
                            renderDesktopRow(
                              tx,
                              true,
                              index === 0 ? `card-group-${item.id}-desktop` : undefined
                            )
                          )
                        : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-slate-100 md:hidden">
            {displayItems.map((item) => {
              if (item.kind === "tx") return renderMobileRow(item.tx);

              const expanded = expandedCards.has(item.id);
              const nestedIds = item.items.map((tx) => tx.id);
              const allNestedSelected = nestedIds.every((id) => selected.has(id));
              return (
                <Fragment key={item.id}>
                  <li className="bg-slate-50/80 px-4 py-2.5">
                    <div className="flex min-h-11 items-center gap-2">
                      {selectMode ? (
                        <RoundedCheckbox
                          checked={allNestedSelected}
                          onChange={() => toggleSelectedMany(nestedIds)}
                          label={`Selecionar todos os lançamentos de ${item.name}`}
                        />
                      ) : null}
                      <button
                        type="button"
                        onClick={() => toggleCard(item.id)}
                        aria-expanded={expanded}
                        aria-controls={`card-group-${item.id}-mobile`}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <ChevronRight
                          className={cn(
                            "h-4 w-4 shrink-0 text-slate-500 transition-transform",
                            expanded && "rotate-90"
                          )}
                        />
                        <CreditCard className="h-3.5 w-3.5 shrink-0 text-brand-700" />
                        <span className="truncate text-xs font-semibold text-slate-700">
                          {item.name}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-500">
                          · {item.items.length}
                        </span>
                      </button>
                      <span className="shrink-0 text-sm font-semibold text-slate-900">
                        − {formatBRL(item.total)}
                      </span>
                    </div>
                  </li>
                  {expanded ? (
                    <ul id={`card-group-${item.id}-mobile`} className="divide-y divide-slate-100">
                      {item.items.map((tx) => renderMobileRow(tx, true))}
                    </ul>
                  ) : null}
                </Fragment>
              );
            })}
          </ul>

          {allDisplayItems.length > visible ? (
            <div className="border-t border-slate-100 p-4 text-center">
              <Button variant="secondary" onClick={() => setVisible((value) => value + 80)}>
                Mostrar mais ({allDisplayItems.length - visible} restantes)
              </Button>
            </div>
          ) : null}
        </Card>
      )}

      <TransactionModal
        open={open}
        onClose={() => setOpen(false)}
        categories={categories}
        accounts={accounts}
        methods={methods}
        initial={editing}
        initialType={fixedType}
      />

      <BulkEditModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onSaved={() => {
          setBulkOpen(false);
          setSelectMode(false);
          setSelected(new Set());
        }}
        transactions={selectedRows}
        categories={categories}
        accounts={accounts}
        methods={methods}
      />
    </div>
  );
}
