import { unstable_cache } from "next/cache";
import { getDb } from "./db";
import { CACHE_TAGS } from "./cache";
import { cardInvoiceFor, cardInvoiceMonthForDueMonth } from "./cards";
import {
  addMonths,
  formatBR,
  lastMonths,
  monthEnd,
  monthLabel,
  monthLabelLong,
  monthOf,
  monthStart,
  todayISO,
  yearOf,
} from "./dates";
import type {
  Account,
  CardOverview,
  CardSummary,
  Category,
  CompactTransaction,
  DashboardData,
  DueToday,
  InboxItem,
  MonthTotals,
  PaymentMethod,
  RecurringRule,
  TransactionView,
  TxType,
} from "./types";

type Row = Record<string, unknown>;

/**
 * Data efetiva para listas e fluxo de caixa. Compras no cartão aparecem no
 * vencimento da fatura; a data original da compra continua em `t.date`.
 */
const EFFECTIVE_DATE_SQL = `CASE
  WHEN t.type = 'despesa' AND m.is_credit_card = 1 AND t.due_date IS NOT NULL
  THEN t.due_date
  ELSE t.date
END`;

/**
 * Contas marcadas como "fora do saldo geral" (VA/VR e afins) não entram nos
 * totais gerais nem nas previsões. Elas continuam visíveis em Saldos por Conta,
 * nos lançamentos e no gráfico de gastos por forma de pagamento.
 */
const GENERAL_ACCOUNT_SQL = `COALESCE(a.include_in_total, 1) <> 0`;

function mapTransaction(row: Row): TransactionView {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    type: row.type as TxType,
    date: String(row.date),
    display_date: row.display_date ? String(row.display_date) : String(row.date),
    amount_cents: Number(row.amount_cents),
    description: String(row.description ?? ""),
    category_id: (row.category_id as string) ?? null,
    account_id: (row.account_id as string) ?? null,
    method_id: (row.method_id as string) ?? null,
    status: row.status as TransactionView["status"],
    source: String(row.source),
    external_id: (row.external_id as string) ?? null,
    invoice_month: (row.invoice_month as string) ?? null,
    due_date: (row.due_date as string) ?? null,
    notes: (row.notes as string) ?? null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    category_name: (row.category_name as string) ?? null,
    category_color: (row.category_color as string) ?? null,
    account_name: (row.account_name as string) ?? null,
    method_name: (row.method_name as string) ?? null,
  };
}

async function loadLookups(
  userId: string,
  includeArchived = false
): Promise<{
  categories: Category[];
  accounts: Account[];
  methods: PaymentMethod[];
}> {
  const db = getDb();
  const filter = includeArchived ? "" : " AND archived = 0";
  const [categories, accounts, methods] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM categories WHERE user_id = ?${filter} ORDER BY type ASC, sort_order ASC, name ASC`
      )
      .all<Category>(userId),
    db
      .prepare(
        `SELECT * FROM accounts WHERE user_id = ?${filter} ORDER BY sort_order ASC, name ASC`
      )
      .all<Account>(userId),
    db
      .prepare(
        `SELECT * FROM payment_methods WHERE user_id = ?${filter} ORDER BY sort_order ASC, name ASC`
      )
      .all<PaymentMethod>(userId),
  ]);
  return {
    categories: categories.map((row) => ({ ...row })),
    accounts: accounts.map((row) => ({ ...row })),
    methods: methods.map((row) => ({ ...row })),
  };
}

export const getLookups = unstable_cache(loadLookups, ["lookups"], {
  revalidate: 60 * 60,
  tags: [CACHE_TAGS.lookups],
});

async function loadBalances(
  userId: string
): Promise<Array<{ account: Account; balance: number }>> {
  const rows = await getDb()
    .prepare(
      `SELECT a.*,
              a.initial_balance_cents + COALESCE(SUM(
                CASE
                  WHEN t.status = 'confirmado' AND t.type = 'receita' THEN t.amount_cents
                  WHEN t.status = 'confirmado' AND t.type = 'despesa' THEN -t.amount_cents
                  ELSE 0
                END
              ), 0) AS balance
       FROM accounts a
       LEFT JOIN transactions t ON t.account_id = a.id
       WHERE a.user_id = ? AND a.archived = 0
       GROUP BY a.id
       ORDER BY a.sort_order ASC, a.name ASC`
    )
    .all<Account & { balance: number }>(userId);

  return rows.map((row) => ({ account: { ...row }, balance: Number(row.balance) }));
}

export const getBalances = unstable_cache(loadBalances, ["balances"], {
  revalidate: 60,
  tags: [CACHE_TAGS.transactions, CACHE_TAGS.accounts],
});

async function loadMonthOptions(userId: string): Promise<string[]> {
  const rows = await getDb()
    .prepare(
      `SELECT DISTINCT substr(${EFFECTIVE_DATE_SQL}, 1, 7) AS month
       FROM transactions t
       LEFT JOIN payment_methods m ON m.id = t.method_id
       WHERE t.user_id = ?
       ORDER BY month DESC LIMIT 48`
    )
    .all<{ month: string }>(userId);
  const now = monthOf(todayISO());
  const months = rows.map((r) => r.month);
  if (!months.includes(now)) months.unshift(now);
  return months;
}

export const getMonthOptions = unstable_cache(loadMonthOptions, ["months"], {
  revalidate: 60,
  tags: [CACHE_TAGS.transactions],
});

export async function getDueToday(userId: string): Promise<DueToday> {
  const row = await getDb()
    .prepare(
      `WITH non_card AS (
         SELECT COUNT(*)::int AS count,
                COALESCE(SUM(t.amount_cents), 0)::bigint AS total
         FROM transactions t
         LEFT JOIN payment_methods m ON m.id = t.method_id
         LEFT JOIN accounts a ON a.id = t.account_id
         WHERE t.user_id = ? AND t.type = 'despesa' AND t.status = 'previsto'
           AND t.date = ?
           AND (m.id IS NULL OR m.is_credit_card = 0)
           AND ${GENERAL_ACCOUNT_SQL}
       ),
       card_invoices AS (
         SELECT t.method_id, t.invoice_month,
                COALESCE(SUM(t.amount_cents), 0)::bigint AS total
         FROM transactions t
         JOIN payment_methods m ON m.id = t.method_id AND m.is_credit_card = 1
         WHERE t.user_id = ? AND t.type = 'despesa' AND t.due_date = ?
         GROUP BY t.method_id, t.invoice_month
       ),
       unpaid AS (
         SELECT COUNT(*)::int AS count,
                COALESCE(SUM(ci.total), 0)::bigint AS total
         FROM card_invoices ci
         WHERE NOT EXISTS (
           SELECT 1 FROM card_payments cp
           WHERE cp.user_id = ? AND cp.method_id = ci.method_id
             AND cp.month = ci.invoice_month
         )
       )
       SELECT
         (SELECT count FROM non_card) + (SELECT count FROM unpaid) AS count,
         (SELECT total FROM non_card) + (SELECT total FROM unpaid) AS total`
    )
    .get<{ count: number; total: number }>(
      userId,
      todayISO(),
      userId,
      todayISO(),
      userId
    );
  return { count: Number(row?.count ?? 0), total: Number(row?.total ?? 0) };
}

async function loadShellData(
  userId: string
): Promise<{ pendingInbox: number; dueToday: DueToday }> {
  const [pendingInbox, dueToday] = await Promise.all([
    getPendingInboxCount(userId),
    getDueToday(userId),
  ]);
  return { pendingInbox, dueToday };
}

export const getShellData = unstable_cache(loadShellData, ["shell"], {
  revalidate: 30,
  tags: [CACHE_TAGS.transactions, CACHE_TAGS.inbox],
});

async function loadCardOverview(
  userId: string,
  month: string
): Promise<CardOverview> {
  const db = getDb();
  // O mês selecionado é o mês de vencimento da fatura. Para cartões que vencem
  // depois do fechamento (ex.: fecha 25, vence 1), a fatura fechou no mês
  // anterior, então buscamos compras com folga suficiente para os dois casos.
  const from = monthStart(addMonths(month, -3));
  const to = monthEnd(month);
  const previousMonth = addMonths(month, -1);

  const [methodRows, transactionRows, paidRows] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM payment_methods
         WHERE user_id = ? AND is_credit_card = 1 AND archived = 0
         ORDER BY sort_order ASC, name ASC`
      )
      .all<PaymentMethod>(userId),
    db
      .prepare(
        `SELECT t.*, c.name AS category_name, c.color AS category_color,
                a.name AS account_name, m.name AS method_name
         FROM transactions t
         JOIN payment_methods m ON m.id = t.method_id AND m.is_credit_card = 1
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN accounts a ON a.id = t.account_id
         WHERE t.user_id = ? AND t.type = 'despesa' AND t.date >= ? AND t.date <= ?
         ORDER BY t.date ASC, m.name ASC, t.created_at ASC`
      )
      .all<Row>(userId, from, to),
    db
      .prepare(
        `SELECT method_id, month, paid_at FROM card_payments
         WHERE user_id = ? AND month IN (?, ?)`
      )
      .all<{ method_id: string; month: string; paid_at: string }>(
        userId,
        month,
        previousMonth
      ),
  ]);

  const methodsById = new Map(methodRows.map((method) => [method.id, method]));
  const paidByInvoice = new Map(
    paidRows.map((row) => [`${row.method_id}|${row.month}`, row.paid_at])
  );

  const visible = transactionRows
    .map(mapTransaction)
    .filter((row) => {
      if (!row.method_id) return false;
      const method = methodsById.get(row.method_id);
      if (!method) return false;
      const invoiceMonth = cardInvoiceMonthForDueMonth(month, method);
      return cardInvoiceFor(row.date, method).invoiceMonth === invoiceMonth;
    });

  const cards: CardSummary[] = methodRows.map((method) => {
    const items = visible.filter((row) => row.method_id === method.id);
    const total = items.reduce((acc, row) => acc + row.amount_cents, 0);
    const confirmed = items
      .filter((row) => row.status === "confirmado")
      .reduce((acc, row) => acc + row.amount_cents, 0);
    const previsto = items
      .filter((row) => row.status === "previsto")
      .reduce((acc, row) => acc + row.amount_cents, 0);
    const invoiceMonth = cardInvoiceMonthForDueMonth(month, method);
    return {
      method,
      total,
      confirmed,
      previsto,
      count: items.length,
      paidAt: paidByInvoice.get(`${method.id}|${invoiceMonth}`) ?? null,
    };
  });

  return {
    month,
    cards,
    transactions: visible,
    total: cards.reduce((acc, card) => acc + card.total, 0),
    previsto: cards.reduce((acc, card) => acc + card.previsto, 0),
  };
}

export const getCardOverview = unstable_cache(loadCardOverview, ["cards"], {
  revalidate: 60,
  tags: [CACHE_TAGS.transactions, CACHE_TAGS.cards, CACHE_TAGS.lookups],
});

export async function getTransactions(userId: string, limit = 4000): Promise<TransactionView[]> {
  const rows = await getDb()
    .prepare(
      `SELECT t.*, c.name AS category_name, c.color AS category_color,
              a.name AS account_name, m.name AS method_name,
              ${EFFECTIVE_DATE_SQL} AS display_date
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN accounts a ON a.id = t.account_id
       LEFT JOIN payment_methods m ON m.id = t.method_id
       WHERE t.user_id = ?
       ORDER BY t.date DESC, t.created_at DESC
       LIMIT ?`
    )
    .all<Row>(userId, limit);
  return rows.map(mapTransaction);
}

function mapCompactRows(
  rows: Row[],
  lookups: {
    categories: Category[];
    accounts: Account[];
    methods: PaymentMethod[];
  }
): CompactTransaction[] {
  const categoryIndex = new Map(lookups.categories.map((item, index) => [item.id, index]));
  const accountIndex = new Map(lookups.accounts.map((item, index) => [item.id, index]));
  const methodIndex = new Map(lookups.methods.map((item, index) => [item.id, index]));

  return rows.map((row) => {
    const categoryId = row.category_id ? String(row.category_id) : null;
    const accountId = row.account_id ? String(row.account_id) : null;
    const methodId = row.method_id ? String(row.method_id) : null;
    return [
      String(row.id),
      row.type === "receita" ? 1 : 0,
      String(row.date),
      Number(row.amount_cents),
      String(row.description ?? ""),
      categoryId !== null ? (categoryIndex.get(categoryId) ?? -1) : -1,
      accountId !== null ? (accountIndex.get(accountId) ?? -1) : -1,
      methodId !== null ? (methodIndex.get(methodId) ?? -1) : -1,
      row.status === "confirmado" ? 1 : 0,
      row.notes ? String(row.notes) : null,
      row.display_date ? String(row.display_date) : String(row.date),
    ];
  });
}

async function loadCompactRows(userId: string, limit: number): Promise<Row[]> {
  return getDb()
    .prepare(
      `SELECT t.id, t.type, t.date, ${EFFECTIVE_DATE_SQL} AS display_date,
              t.amount_cents, t.description, t.category_id, t.account_id,
              t.method_id, t.status, t.notes
       FROM transactions t
       LEFT JOIN payment_methods m ON m.id = t.method_id
       WHERE t.user_id = ?
       ORDER BY display_date DESC, t.created_at DESC
       LIMIT ?`
    )
    .all<Row>(userId, limit);
}

const getCompactRows = unstable_cache(loadCompactRows, ["transactions-compact"], {
  revalidate: 30,
  tags: [CACHE_TAGS.transactions],
});

export async function getTransactionsCompact(
  userId: string,
  lookups: {
    categories: Category[];
    accounts: Account[];
    methods: PaymentMethod[];
  },
  limit = 4000
): Promise<CompactTransaction[]> {
  return mapCompactRows(await getCompactRows(userId, limit), lookups);
}

/**
 * Carrega tudo que a página de lançamentos precisa em um único lote:
 * lookups (3 consultas em paralelo), transações e meses. As consultas de
 * lookups e transações vêm do cache de dados do Next quando possível.
 */
export async function getTransactionsPageData(
  userId: string,
  limit = 4000
): Promise<{
  lookups: {
    categories: Category[];
    accounts: Account[];
    methods: PaymentMethod[];
  };
  transactions: CompactTransaction[];
  months: string[];
}> {
  const [lookups, rows, months] = await Promise.all([
    getLookups(userId, true),
    getCompactRows(userId, limit),
    getMonthOptions(userId),
  ]);
  return {
    lookups,
    transactions: mapCompactRows(rows, lookups),
    months,
  };
}

export async function getPendingInbox(userId: string): Promise<InboxItem[]> {
  const rows = await getDb()
    .prepare(
      `SELECT * FROM inbox WHERE user_id = ? AND status = 'pendente'
       ORDER BY created_at DESC LIMIT 30`
    )
    .all<InboxItem>(userId);
  return rows.map((row) => ({ ...row }));
}

export async function getPendingInboxCount(userId: string): Promise<number> {
  const row = await getDb()
    .prepare(
      "SELECT COUNT(*)::int AS total FROM inbox WHERE user_id = ? AND status = 'pendente'"
    )
    .get<{ total: number }>(userId);
  return row?.total ?? 0;
}

async function loadDashboard(
  userId: string,
  periodKey = "mes",
  customFrom?: string,
  customTo?: string
): Promise<DashboardData> {
  const db = getDb();
  const today = todayISO();
  const nowMonth = monthOf(today);
  const key = ["12m", "mes", "ano", "todos", "custom"].includes(periodKey)
    ? periodKey
    : "mes";

  let from: string;
  let to: string;
  let label: string;

  if (key === "custom" && customFrom && customTo) {
    from = customFrom;
    to = customTo;
    label = `${formatBR(from)} – ${formatBR(to)}`;
  } else if (key === "mes") {
    from = monthStart(nowMonth);
    to = monthEnd(nowMonth);
    label = monthLabelLong(nowMonth);
  } else if (key === "ano") {
    from = `${yearOf(today)}-01-01`;
    to = `${yearOf(today)}-12-31`;
    label = `Ano ${yearOf(today)}`;
  } else if (key === "todos") {
    from = "2000-01-01";
    to = "2999-12-31";
    label = "Todo o período";
  } else {
    from = monthStart(addMonths(nowMonth, -11));
    to = monthEnd(nowMonth);
    label = "Últimos 12 meses";
  }

  const forecastMonths = [nowMonth, addMonths(nowMonth, 1), addMonths(nowMonth, 2)];
  const forecastFrom = monthStart(forecastMonths[0]);
  const forecastTo = monthEnd(forecastMonths[forecastMonths.length - 1]);
  const chartMonths =
    key === "ano"
      ? Array.from({ length: 12 }, (_, i) => `${yearOf(today)}-${String(i + 1).padStart(2, "0")}`)
      : lastMonths(12, nowMonth);
  const chartFrom = monthStart(chartMonths[0]);
  const chartTo = monthEnd(chartMonths[chartMonths.length - 1]);

  // Todas as consultas são independentes. Disparar em paralelo reduz a
  // navegação de ~9 idas ao banco para ~2 lotes (o pool tem 5 conexões).
  const [
    totalsRows,
    forecastRows,
    monthlyRows,
    categoryRows,
    methodRows,
    balances,
    recentRows,
    upcomingRows,
    pending,
    months,
  ] = await Promise.all([
    db
      .prepare(
        `SELECT t.type, t.status, SUM(t.amount_cents) AS total
         FROM transactions t
         LEFT JOIN payment_methods m ON m.id = t.method_id
         LEFT JOIN accounts a ON a.id = t.account_id
         WHERE t.user_id = ? AND ${EFFECTIVE_DATE_SQL} >= ? AND ${EFFECTIVE_DATE_SQL} <= ?
           AND ${GENERAL_ACCOUNT_SQL}
         GROUP BY t.type, t.status`
      )
      .all<{ type: TxType; status: string; total: number }>(userId, from, to),
    db
      .prepare(
        `SELECT substr(${EFFECTIVE_DATE_SQL}, 1, 7) AS month, t.type, SUM(t.amount_cents) AS total
         FROM transactions t
         LEFT JOIN payment_methods m ON m.id = t.method_id
         LEFT JOIN accounts a ON a.id = t.account_id
         WHERE t.user_id = ? AND ${EFFECTIVE_DATE_SQL} >= ? AND ${EFFECTIVE_DATE_SQL} <= ?
           AND ${GENERAL_ACCOUNT_SQL}
         GROUP BY 1, t.type`
      )
      .all<{ month: string; type: TxType; total: number }>(
        userId,
        forecastFrom,
        forecastTo
      ),
    db
      .prepare(
        `SELECT substr(${EFFECTIVE_DATE_SQL}, 1, 7) AS month, t.type, SUM(t.amount_cents) AS total
         FROM transactions t
         LEFT JOIN payment_methods m ON m.id = t.method_id
         LEFT JOIN accounts a ON a.id = t.account_id
         WHERE t.user_id = ? AND t.status = 'confirmado'
           AND ${EFFECTIVE_DATE_SQL} >= ? AND ${EFFECTIVE_DATE_SQL} <= ?
           AND ${GENERAL_ACCOUNT_SQL}
         GROUP BY 1, t.type`
      )
      .all<{ month: string; type: TxType; total: number }>(userId, chartFrom, chartTo),
    db
      .prepare(
        `SELECT COALESCE(c.id, 'sem') AS id, COALESCE(c.name, 'Sem categoria') AS name,
                COALESCE(c.color, '#94a3b8') AS color, SUM(t.amount_cents) AS total
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN payment_methods m ON m.id = t.method_id
         LEFT JOIN accounts a ON a.id = t.account_id
         WHERE t.user_id = ? AND t.type = 'despesa' AND t.status = 'confirmado'
           AND ${EFFECTIVE_DATE_SQL} >= ? AND ${EFFECTIVE_DATE_SQL} <= ?
           AND ${GENERAL_ACCOUNT_SQL}
         GROUP BY c.id, c.name, c.color
         ORDER BY total DESC`
      )
      .all<{ id: string; name: string; color: string; total: number }>(userId, from, to),
    // Por forma de pagamento continua incluindo VA/VR: é o detalhamento onde
    // essas contas devem aparecer, mesmo fora do saldo geral.
    db
      .prepare(
        `SELECT COALESCE(m.name, a.name, 'Sem forma') AS name, SUM(t.amount_cents) AS total
         FROM transactions t
         LEFT JOIN payment_methods m ON m.id = t.method_id
         LEFT JOIN accounts a ON a.id = t.account_id
         WHERE t.user_id = ? AND t.type = 'despesa' AND t.status = 'confirmado'
           AND ${EFFECTIVE_DATE_SQL} >= ? AND ${EFFECTIVE_DATE_SQL} <= ?
         GROUP BY COALESCE(m.name, a.name, 'Sem forma')
         ORDER BY total DESC
         LIMIT 10`
      )
      .all<{ name: string; total: number }>(userId, from, to),
    getBalances(userId),
    db
      .prepare(
        `SELECT t.*, c.name AS category_name, c.color AS category_color,
                a.name AS account_name, m.name AS method_name,
                ${EFFECTIVE_DATE_SQL} AS display_date
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN accounts a ON a.id = t.account_id
         LEFT JOIN payment_methods m ON m.id = t.method_id
         WHERE t.user_id = ? AND t.status = 'confirmado' AND ${EFFECTIVE_DATE_SQL} <= ?
         ORDER BY display_date DESC, t.created_at DESC
         LIMIT 8`
      )
      .all<Row>(userId, today),
    db
      .prepare(
        `SELECT t.*, c.name AS category_name, c.color AS category_color,
                a.name AS account_name, m.name AS method_name,
                ${EFFECTIVE_DATE_SQL} AS display_date
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN accounts a ON a.id = t.account_id
         LEFT JOIN payment_methods m ON m.id = t.method_id
         WHERE t.user_id = ? AND t.status = 'previsto' AND ${EFFECTIVE_DATE_SQL} >= ?
           AND ${GENERAL_ACCOUNT_SQL}
         ORDER BY display_date ASC
         LIMIT 8`
      )
      .all<Row>(userId, today),
    db
      .prepare("SELECT COUNT(*) AS total FROM inbox WHERE user_id = ? AND status = 'pendente'")
      .get<{ total: number }>(userId),
    getMonthOptions(userId),
  ]);

  let receitas = 0;
  let despesas = 0;
  for (const r of totalsRows) {
    if (r.status !== "confirmado") continue;
    if (r.type === "receita") receitas += Number(r.total);
    if (r.type === "despesa") despesas += Number(r.total);
  }

  const forecastMap = new Map<string, { receitas: number; despesas: number }>();
  for (const month of forecastMonths) forecastMap.set(month, { receitas: 0, despesas: 0 });
  for (const r of forecastRows) {
    const entry = forecastMap.get(String(r.month));
    if (!entry) continue;
    if (r.type === "receita") entry.receitas += Number(r.total);
    if (r.type === "despesa") entry.despesas += Number(r.total);
  }
  const baseBalance = balances
    .filter((item) => item.account.include_in_total !== 0)
    .reduce((acc, item) => acc + Number(item.account.initial_balance_cents), 0);
  const beforeForecastConfirmed = Number((await db
    .prepare(
      `SELECT COALESCE(SUM(
        CASE
          WHEN t.type = 'receita' THEN t.amount_cents
          WHEN t.type = 'despesa' THEN -t.amount_cents
          ELSE 0
        END
      ), 0) AS total
       FROM transactions t
       LEFT JOIN payment_methods m ON m.id = t.method_id
       LEFT JOIN accounts a ON a.id = t.account_id
       WHERE t.user_id = ? AND t.status = 'confirmado' AND ${EFFECTIVE_DATE_SQL} < ?
         AND ${GENERAL_ACCOUNT_SQL}`
    )
    .get<{ total: number }>(userId, forecastFrom))?.total ?? 0);
  let running = baseBalance + beforeForecastConfirmed;
  const forecast: MonthTotals[] = forecastMonths.map((month) => {
    const entry = forecastMap.get(month)!;
    const saldo = entry.receitas - entry.despesas;
    running += saldo;
    return {
      month,
      label: monthLabelLong(month),
      receitas: entry.receitas,
      despesas: entry.despesas,
      saldo,
      saldoAcumulado: running,
    };
  });

  const monthlyMap = new Map<string, { receitas: number; despesas: number }>();
  for (const m of chartMonths) monthlyMap.set(m, { receitas: 0, despesas: 0 });
  for (const r of monthlyRows) {
    const entry = monthlyMap.get(String(r.month));
    if (!entry) continue;
    if (r.type === "receita") entry.receitas += Number(r.total);
    if (r.type === "despesa") entry.despesas += Number(r.total);
  }
  const monthly: MonthTotals[] = chartMonths.map((m) => {
    const entry = monthlyMap.get(m)!;
    return {
      month: m,
      label: monthLabel(m),
      receitas: entry.receitas,
      despesas: entry.despesas,
      saldo: entry.receitas - entry.despesas,
    };
  });

  const totalBalance = balances
    .filter((item) => item.account.include_in_total !== 0)
    .reduce((acc, item) => acc + item.balance, 0);

  return {
    period: { from, to, label, key },
    totals: {
      receitas,
      despesas,
      resultado: receitas - despesas,
    },
    forecast,
    balances,
    totalBalance,
    monthly,
    byCategory: categoryRows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      color: String(r.color),
      total: Number(r.total),
    })),
    byMethod: methodRows.map((r) => ({ name: String(r.name), total: Number(r.total) })),
    upcoming: upcomingRows.map(mapTransaction),
    recent: recentRows.map(mapTransaction),
    pendingInbox: Number(pending?.total ?? 0),
    months,
  };
}

export const getDashboard = unstable_cache(loadDashboard, ["dashboard"], {
  revalidate: 30,
  tags: [
    CACHE_TAGS.transactions,
    CACHE_TAGS.lookups,
    CACHE_TAGS.accounts,
    CACHE_TAGS.inbox,
  ],
});

async function loadRecurringRules(userId: string): Promise<RecurringRule[]> {
  const rows = await getDb()
    .prepare(
      `SELECT * FROM recurring_rules WHERE user_id = ? ORDER BY active DESC, type ASC, description ASC`
    )
    .all<RecurringRule>(userId);
  return rows.map((row) => ({ ...row }));
}

export const getRecurringRules = unstable_cache(loadRecurringRules, ["recurring"], {
  revalidate: 60,
  tags: [CACHE_TAGS.recurring, CACHE_TAGS.lookups],
});

