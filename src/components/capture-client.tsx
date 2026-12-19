"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  ClipboardPaste,
  Copy,
  Loader2,
  Smartphone,
  Trash2,
  Wand2,
} from "lucide-react";
import { Button, Card, CardHeader, Field } from "@/components/ui";
import { notifyInboxChanged } from "@/components/inbox-badge";
import { cn } from "@/lib/cn";
import { cardInvoiceFor, cardInvoiceLabel } from "@/lib/cards";
import { formatBR, todayISO } from "@/lib/dates";
import { centsToInput, formatBRL, parseMoneyToCents } from "@/lib/money";
import { parseCapture } from "@/lib/parse-capture";
import { defaultExpenseMethodId, expenseMethods, isCashMethod } from "@/lib/payment-methods";
import type {
  Account,
  Category,
  InboxItem,
  PaymentMethod,
  TxStatus,
  TxType,
} from "@/lib/types";

function normalizeMatchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const NAME_STOPWORDS = new Set([
  "bank",
  "banco",
  "cartao",
  "card",
  "conta",
  "credito",
  "debito",
  "pagamento",
  "pix",
  "do",
  "da",
  "de",
  "dos",
  "das",
  "e",
]);

const METHOD_ALIASES: Array<{ tokens: string[]; patterns: RegExp[] }> = [
  { tokens: ["nubank", "nu"], patterns: [/\bnubank\b/i, /\bnu\s*bank\b/i, /\bnu\b(?=.*(?:cartao|compra|pix|credito|debito|notificacao|app))/i] },
  { tokens: ["c6", "c6 bank"], patterns: [/\bc6\b/i] },
  { tokens: ["itau"], patterns: [/\bitau\b/i] },
  { tokens: ["bradesco", "brad"], patterns: [/\bbradesco\b/i, /\bbrad\b/i] },
  { tokens: ["santander"], patterns: [/\bsantander\b/i] },
  { tokens: ["inter"], patterns: [/\bbanco inter\b/i, /\binter\b/i] },
  { tokens: ["picpay"], patterns: [/\bpicpay\b/i, /\bpic pay\b/i] },
  { tokens: ["banco do brasil", "bb"], patterns: [/\bbanco do brasil\b/i, /\bbb\b/i] },
  { tokens: ["caixa"], patterns: [/\bcaixa\b/i, /\bcef\b/i] },
  { tokens: ["mercado pago", "mercadopago"], patterns: [/\bmercado\s*pago\b/i] },
  { tokens: ["carteira", "wallet", "apple wallet"], patterns: [/\bcarteira\b/i, /\bapple wallet\b/i, /\bwallet\b/i] },
  { tokens: ["neon"], patterns: [/\bneon\b/i] },
  { tokens: ["next"], patterns: [/\bnext\b/i] },
  { tokens: ["will"], patterns: [/\bwill\s*bank\b/i] },
  { tokens: ["xp"], patterns: [/\bxp\b/i] },
  { tokens: ["btg"], patterns: [/\bbtg\b/i] },
  { tokens: ["sicoob"], patterns: [/\bsicoob\b/i] },
  { tokens: ["sicredi"], patterns: [/\bsicredi\b/i] },
];

function matchByName<T extends { name: string }>(items: T[], text: string): T | undefined {
  const normalizedText = normalizeMatchText(text);
  let best: T | undefined;
  let bestScore = 0;

  for (const item of items) {
    const name = normalizeMatchText(item.name);
    if (!name) continue;

    let score = 0;

    if (name.length >= 3) {
      if (new RegExp(`\\b${escapeRegExp(name)}\\b`, "i").test(normalizedText)) {
        score = Math.max(score, 100 + name.length);
      } else if (normalizedText.includes(name)) {
        score = Math.max(score, 80 + name.length);
      }
    }

    // Tokens significativos do nome (ex.: "Nubank" em "Conta Nubank").
    const tokens = name.split(/\s+/).filter((token) => {
      if (!token || NAME_STOPWORDS.has(token)) return false;
      if (token.length >= 3) return true;
      return token === "bb" || token === "xp" || /\d/.test(token);
    });
    for (const token of tokens) {
      if (new RegExp(`\\b${escapeRegExp(token)}\\b`, "i").test(normalizedText)) {
        score = Math.max(score, 65 + token.length);
      }
    }

    // Apelidos de banco (ex.: conta "Nu" reconhecida na notificação "Nubank").
    for (const group of METHOD_ALIASES) {
      const itemMatchesGroup = group.tokens.some((token) => {
        const normalizedToken = normalizeMatchText(token);
        return (
          name === normalizedToken ||
          new RegExp(`\\b${escapeRegExp(normalizedToken)}\\b`, "i").test(name)
        );
      });
      if (!itemMatchesGroup) continue;
      if (group.patterns.some((pattern) => pattern.test(normalizedText))) {
        score = Math.max(score, 90);
      }
    }

    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }

  return best && bestScore >= 65 ? best : undefined;
}

function methodMatchScore(method: PaymentMethod, text: string): number {
  const normalizedText = normalizeMatchText(text);
  const normalizedName = normalizeMatchText(method.name);
  if (!normalizedName) return 0;

  let score = 0;

  // Nome exato da forma no texto (ex.: "C6 Bank", "Nubank", "Itaú")
  const namePattern = new RegExp(`\\b${escapeRegExp(normalizedName)}\\b`, "i");
  if (namePattern.test(normalizedText)) {
    score = Math.max(score, 100 + normalizedName.length);
  } else if (normalizedName.length >= 3 && normalizedText.includes(normalizedName)) {
    score = Math.max(score, 80 + normalizedName.length);
  }

  // Tokens significativos do nome (ex.: "C6" dentro de "C6 Bank")
  const nameTokens = normalizedName.split(/\s+/).filter((token) => {
    if (!token || NAME_STOPWORDS.has(token)) return false;
    if (token.length >= 3) return true;
    return token === "bb" || token === "xp" || /\d/.test(token);
  });
  for (const token of nameTokens) {
    const tokenPattern = new RegExp(`\\b${escapeRegExp(token)}\\b`, "i");
    if (tokenPattern.test(normalizedText)) {
      score = Math.max(score, 70 + token.length);
    }
  }

  // Aliases conhecidos (ex.: app "Nubank" -> forma "Nu", app "Itaú Unibanco" -> "Itaú")
  for (const group of METHOD_ALIASES) {
    const methodMatchesGroup = group.tokens.some((token) => {
      const normalizedToken = normalizeMatchText(token);
      return (
        normalizedName === normalizedToken ||
        new RegExp(`\\b${escapeRegExp(normalizedToken)}\\b`, "i").test(normalizedName)
      );
    });
    if (!methodMatchesGroup) continue;
    if (group.patterns.some((pattern) => pattern.test(normalizedText))) {
      score = Math.max(score, 90);
    }
  }

  return score;
}

function matchMethod(methods: PaymentMethod[], text: string): PaymentMethod | undefined {
  const normalizedText = normalizeMatchText(text);

  let best: PaymentMethod | undefined;
  let bestScore = 0;
  for (const method of methods) {
    const score = methodMatchScore(method, text);
    if (score > bestScore) {
      best = method;
      bestScore = score;
    }
  }
  if (best && bestScore >= 70) return best;

  // Mesma normalização para crédito/cartão (ex.: "CRÉDITO", "Cartao").
  const rules: Array<[RegExp, RegExp]> = [
    [/\bcredito\b/, /\bcredito\b/],
    [/\bdinheiro\b/, /\bdinheiro\b/],
    [/\bboleto\b/, /\bboleto\b/],
    [/\btransferencia\b|\bted\b|\bdoc\b/, /\btransferencia\b|\bted\b|\bdoc\b/],
  ];

  for (const [test, name] of rules) {
    if (!test.test(normalizedText)) continue;
    const found = methods.find((method) => name.test(normalizeMatchText(method.name)));
    if (found) return found;
  }
  return undefined;
}

export function CaptureClient({
  categories,
  accounts,
  methods,
  inbox,
  quick = false,
  initialText = "",
}: {
  categories: Category[];
  accounts: Account[];
  methods: PaymentMethod[];
  inbox: InboxItem[];
  quick?: boolean;
  initialText?: string;
}) {
  const router = useRouter();
  const amountRef = useRef<HTMLInputElement>(null);
  const startedRef = useRef(false);
  const removedRef = useRef<Set<string>>(new Set());

  const [type, setType] = useState<TxType>("despesa");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(todayISO());
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [methodId, setMethodId] = useState(() => defaultExpenseMethodId(methods));
  const [status, setStatus] = useState<TxStatus>("previsto");
  const [installments, setInstallments] = useState(1);

  const [pasteText, setPasteText] = useState(initialText);
  const [items, setItems] = useState<InboxItem[]>(inbox);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (initialText.trim()) {
      interpret(initialText);
    } else if (quick) {
      amountRef.current?.focus();
    }
    // Roda uma única vez: o texto inicial vem da URL de captura rápida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;

    async function loadInbox() {
      try {
        const res = await fetch("/api/inbox", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as { items?: InboxItem[] } | null;
        if (active && Array.isArray(data?.items)) {
          setItems(data.items.filter((item) => !removedRef.current.has(item.id)));
        }
      } catch {
        // Mantém a lista atual se a rede falhar.
      }
    }

    void loadInbox();
    const onFocus = () => void loadInbox();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void loadInbox();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadInbox();
    }, 30_000);

    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(interval);
    };
  }, []);

  const typeCategories = categories.filter((category) => category.type === type);
  const availableMethods = expenseMethods(methods);
  const selectedMethod = type === "despesa"
    ? availableMethods.find((method) => method.id === methodId)
    : null;
  const cardInvoice =
    selectedMethod && selectedMethod.is_credit_card === 1
      ? cardInvoiceFor(date, selectedMethod)
      : null;
  const isCreditCard = selectedMethod?.is_credit_card === 1;
  const canInstallment = type === "despesa" && isCreditCard;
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

  async function save() {
    setError(null);
    setSaved(null);
    const cents = parseMoneyToCents(amount);
    if (cents === null || cents <= 0) {
      setError("Informe um valor maior que zero.");
      amountRef.current?.focus();
      return;
    }
    if (!description.trim()) {
      setError("Informe a descrição.");
      return;
    }
    if (!categoryId) {
      setError("Escolha a categoria.");
      return;
    }
    if (!date) {
      setError("Informe a data.");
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

    setSaving(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          amount: centsToInput(cents),
          date,
          description: description.trim(),
          category_id: categoryId,
          account_id: accountId || null,
          method_id: type === "despesa" ? methodId || null : null,
          status,
          source: "captura",
          ...(canInstallment && installments > 1 ? { installments } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível salvar.");
        return;
      }

      if (reviewingId) {
        const reviewed = reviewingId;
        try {
          const resolveRes = await fetch(`/api/inbox/${reviewed}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "resolve" }),
          });
          if (resolveRes.ok) {
            removedRef.current.add(reviewed);
            setItems((current) => current.filter((entry) => entry.id !== reviewed));
            setReviewingId((current) => (current === reviewed ? null : current));
          }
        } catch {
          // O lançamento foi salvo; se a captura não for resolvida, ela continua pendente.
        }
      }

      notifyInboxChanged();
      setSaved(`${type === "receita" ? "Receita" : "Despesa"} de ${formatBRL(cents)} salva!`);
      setType("despesa");
      setAmount("");
      setDescription("");
      setDate(todayISO());
      setCategoryId("");
      setAccountId("");
      setMethodId(defaultExpenseMethodId(methods));
      setStatus("previsto");
      setInstallments(1);
      setPasteText("");
      amountRef.current?.focus({ preventScroll: true });
      router.refresh();
      window.setTimeout(() => setSaved(null), 4000);
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  function focusAmount(scroll: boolean) {
    const el = amountRef.current;
    if (!el) return;
    if (scroll) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      window.requestAnimationFrame(() => el.focus({ preventScroll: true }));
      return;
    }
    el.focus({ preventScroll: true });
  }

  function interpret(text: string, options?: { scrollToAmount?: boolean }) {
    const parsed = parseCapture(text);
    const nextType = parsed.type ?? type;
    if (parsed.amount_cents) setAmount(centsToInput(parsed.amount_cents));
    if (parsed.type) {
      setType(parsed.type);
      if (parsed.type !== type) setCategoryId("");
    }
    if (parsed.description) setDescription(parsed.description);
    if (parsed.date) setDate(parsed.date);

    const category = matchByName(
      categories.filter((item) => item.type === nextType),
      text
    );
    if (category) setCategoryId(category.id);

    const account = matchByName(accounts, text);
    // Preenche a conta com o app/banco do texto; sem correspondência, "Sem conta".
    setAccountId(account?.id ?? "");

    if (nextType === "despesa") {
      const normalizedText = normalizeMatchText(text);
      const mentionsCredit = /\bcredito\b/.test(normalizedText);
      const mentionsDebit = /\bdebito\b/.test(normalizedText);
      const mentionsCard = /\bcartao\b/.test(normalizedText);
      const mentionsPix = /\bpix\b/.test(normalizedText);

      // Cartão/crédito (mesmo junto com Pix) segue o app/banco da notificação.
      // Débito, inclusive "cartão de débito", usa "À vista" e a conta do app/banco.
      const cardPattern =
        mentionsCredit || (mentionsCard && (mentionsPix || !mentionsDebit));

      if (cardPattern) {
        const method = matchMethod(availableMethods, text);
        setMethodId(method?.id ?? "");
      } else if (mentionsPix || mentionsDebit) {
        const cash = availableMethods.find((method) => isCashMethod(method));
        setMethodId(cash?.id ?? "");
      } else {
        const method = matchMethod(availableMethods, text);
        setMethodId(method?.id ?? "");
      }
    } else {
      setMethodId("");
    }

    setStatus("previsto");
    setError(null);
    focusAmount(options?.scrollToAmount ?? false);
  }

  async function discard(item: InboxItem) {
    setBusyItem(item.id);
    try {
      const res = await fetch(`/api/inbox/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discard" }),
      });
      if (res.ok) {
        removedRef.current.add(item.id);
        if (reviewingId === item.id) setReviewingId(null);
        setItems((current) => current.filter((entry) => entry.id !== item.id));
        notifyInboxChanged();
        router.refresh();
      }
    } finally {
      setBusyItem(null);
    }
  }

  function review(item: InboxItem) {
    setReviewingId(item.id);
    interpret(item.raw_text, { scrollToAmount: true });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
          Rápido
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Captura</h1>
        <p className="mt-1 text-sm text-slate-500">
          Registre um lançamento em poucos toques — ou cole a notificação do banco. Valor,
          descrição, categoria, conta e forma de pagamento são obrigatórios.
        </p>
      </div>

      <Card className="p-5">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => changeType("despesa")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition",
              type === "despesa" ? "bg-white text-rose-600 shadow-sm" : "text-slate-500"
            )}
          >
            <ArrowDownCircle className="h-4 w-4" /> Despesa
          </button>
          <button
            type="button"
            onClick={() => changeType("receita")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition",
              type === "receita" ? "bg-white text-brand-600 shadow-sm" : "text-slate-500"
            )}
          >
            <ArrowUpCircle className="h-4 w-4" /> Receita
          </button>
        </div>

        <div className="mt-4">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl font-semibold text-slate-500">
              R$
            </span>
            <input
              ref={amountRef}
              className={cn(
                "input h-16 pl-12 text-3xl font-semibold tracking-tight",
                type === "receita" ? "text-brand-600" : "text-slate-900"
              )}
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0,00"
              required
            />
          </div>
        </div>

        <div className="mt-3">
          <input
            className="input"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Descrição (ex.: mercado, pix, salário)"
            required
          />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Categoria" className="sm:col-span-2">
            <select
              className="select"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              required
            >
              <option value="" disabled>
                Selecione uma categoria
              </option>
              {typeCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Data" className="min-w-0">
            <input
              className="input w-full min-w-0 text-base"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </Field>
          <Field label="Status">
            <select
              className="select"
              value={status}
              onChange={(event) => setStatus(event.target.value as TxStatus)}
            >
              <option value="confirmado">Confirmado</option>
              <option value="previsto">Previsto</option>
            </select>
          </Field>
          <Field label="Conta" className={type === "receita" ? "sm:col-span-2" : undefined}>
            <select
              className="select"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              required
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
                required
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
          <Field label="Parcelas" className="mt-3">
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

              </p>
            ) : null}
          </Field>
        ) : null}

        {cardInvoice ? (
          <div className="mt-3 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2.5 text-[11px] leading-relaxed text-brand-900">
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

        {error ? (
          <div className="mt-3 rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        ) : null}
        {saved ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-700">
            <Check className="h-4 w-4" /> {saved}
          </div>
        ) : null}

        <Button className="mt-4 h-14 w-full text-base" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}
          Salvar lançamento
        </Button>
      </Card>

      <Card>
        <CardHeader
          title="Colar notificação do banco"
          subtitle="Copie o texto do Pix, compra ou comprovante e deixe o app interpretar"
        />
        <div className="space-y-3 p-5 pt-3">
          <textarea
            className="input min-h-[90px] py-2"
            value={pasteText}
            onChange={(event) => setPasteText(event.target.value)}
            placeholder="Ex.: Pix enviado de R$ 45,90 para Mercado Silva em 05/12"
          />
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => interpret(pasteText, { scrollToAmount: true })}
            disabled={!pasteText.trim()}
          >
            <Wand2 className="h-4 w-4 text-brand-600" /> Interpretar e preencher
          </Button>
        </div>
      </Card>

      {items.length > 0 ? (
        <Card>
          <CardHeader
            title={`Capturas pendentes (${items.length})`}
            subtitle="Enviadas pelo atalho ou pelo app"
          />
          <ul className="space-y-3 p-5 pt-3">
            {items.map((item) => (
              <li
                key={item.id}
                className={cn(
                  "rounded-xl border p-3 transition",
                  reviewingId === item.id
                    ? "border-brand-300 bg-brand-50/50 ring-1 ring-brand-200"
                    : "border-slate-200"
                )}
              >
                <p
                  className={cn(
                    "whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-600",
                    reviewingId === item.id ? "" : "line-clamp-2"
                  )}
                >
                  {item.raw_text}
                </p>
                {reviewingId === item.id ? (
                  <p className="mt-1 text-[10px] font-semibold text-brand-700">
                    Em revisão — salve o lançamento acima para concluir
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800">
                    {item.parsed_amount_cents ? formatBRL(item.parsed_amount_cents) : "sem valor"}
                    {item.parsed_type ? (
                      <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                        {item.parsed_type === "receita" ? "receita" : "despesa"}
                      </span>
                    ) : null}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void navigator.clipboard.writeText(item.raw_text).catch(() => {})}
                      aria-label="Copiar texto da notificação"
                      title="Copiar texto recebido"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => review(item)}>
                      <ClipboardPaste className="h-3.5 w-3.5" /> Revisar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => discard(item)}
                      disabled={busyItem === item.id}
                      className="text-rose-500"
                      aria-label="Descartar"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="flex items-center gap-3 p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
          <Smartphone className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-800">Quer capturar notificações?</p>
          <p className="text-[11px] leading-relaxed text-slate-500">
            No iPhone, use Atalhos. No Android, use um app de automação. Ou cole o texto aqui.
          </p>
        </div>
        <a
          href="/config#atalho"
          className="shrink-0 text-xs font-semibold text-brand-700 hover:underline"
        >
          Configurar
        </a>
      </Card>
    </div>
  );
}
