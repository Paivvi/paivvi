import { getDb } from "./db";
import { cardInvoiceFor } from "./cards";
import { parseMoneyToCents } from "./money";
import type { PaymentMethod, TxStatus, TxType } from "./types";

type Row = Record<string, unknown>;

export interface TxInput {
  type: TxType;
  date: string;
  amount_cents: number;
  description: string;
  category_id: string | null;
  account_id: string | null;
  method_id: string | null;
  status: TxStatus;
  invoice_month: string | null;
  due_date: string | null;
  notes: string | null;
  source?: string;
  external_id?: string | null;
}

export type NormalizeResult =
  | { ok: true; value: TxInput }
  | { ok: false; error: string };

async function refBelongsToUser(
  table: "categories" | "accounts" | "payment_methods",
  id: string | null,
  userId: string
): Promise<string | null> {
  if (!id) return null;
  const row = await getDb()
    .prepare(`SELECT id FROM ${table} WHERE id = ? AND user_id = ?`)
    .get<Row>(id, userId);
  return row ? id : null;
}

export async function cardFieldsForTransaction(
  userId: string,
  type: TxType,
  date: string,
  methodId: string | null
): Promise<{ invoice_month: string | null; due_date: string | null }> {
  if (type !== "despesa" || !methodId) {
    return { invoice_month: null, due_date: null };
  }
  const method = await getDb()
    .prepare(
      "SELECT * FROM payment_methods WHERE id = ? AND user_id = ? AND is_credit_card = 1"
    )
    .get<PaymentMethod>(methodId, userId);
  if (!method) return { invoice_month: null, due_date: null };
  const invoice = cardInvoiceFor(date, method);
  return { invoice_month: invoice.invoiceMonth, due_date: invoice.dueDate };
}

export async function normalizeTxInput(
  body: Record<string, unknown>,
  userId: string
): Promise<NormalizeResult> {
  const type = body.type === "receita" ? "receita" : body.type === "despesa" ? "despesa" : null;
  if (!type) return { ok: false, error: "Tipo inválido." };

  const date = String(body.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Data inválida." };

  let cents: number | null = null;
  if (typeof body.amount_cents === "number") {
    cents = Math.round(body.amount_cents);
  } else {
    cents = parseMoneyToCents(String(body.amount ?? ""));
  }
  if (cents === null || !Number.isFinite(cents) || cents <= 0) {
    return { ok: false, error: "Informe um valor maior que zero." };
  }

  const status: TxStatus = body.status === "previsto" ? "previsto" : "confirmado";

  const description = String(body.description ?? "").trim().slice(0, 240);

  const [categoryId, accountId, rawMethodId] = await Promise.all([
    refBelongsToUser("categories", (body.category_id as string) || null, userId),
    refBelongsToUser("accounts", (body.account_id as string) || null, userId),
    refBelongsToUser("payment_methods", (body.method_id as string) || null, userId),
  ]);

  const methodId = type === "receita" ? null : rawMethodId;
  const card = await cardFieldsForTransaction(userId, type, date, methodId);

  return {
    ok: true,
    value: {
      type,
      date,
      amount_cents: cents,
      description,
      category_id: categoryId,
      account_id: accountId,
      method_id: methodId,
      status,
      invoice_month: card.invoice_month,
      due_date: card.due_date,
      notes: body.notes ? String(body.notes).slice(0, 1000) : null,
      source: body.source ? String(body.source) : "manual",
      external_id: body.external_id ? String(body.external_id) : null,
    },
  };
}

export async function insertTransaction(userId: string, tx: TxInput): Promise<string> {
  const db = getDb();
  const id = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO transactions
      (id, user_id, type, date, amount_cents, description, category_id, account_id, method_id, status, source, external_id, invoice_month, due_date, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    tx.type,
    tx.date,
    tx.amount_cents,
    tx.description,
    tx.category_id,
    tx.account_id,
    tx.method_id,
    tx.status,
    tx.source ?? "manual",
    tx.external_id ?? null,
    tx.invoice_month,
    tx.due_date,
    tx.notes
  );
  return id;
}
