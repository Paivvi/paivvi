import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { cardFieldsForTransaction } from "@/lib/tx";
import type { Transaction } from "@/lib/types";
import type { TxStatus, TxType } from "@/lib/types";
import { parseMoneyToCents } from "@/lib/money";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const db = getDb();
  const existing = await db
    .prepare("SELECT * FROM transactions WHERE id = ? AND user_id = ?")
    .get<Transaction>(id, user.dataUserId);
  if (!existing) return NextResponse.json({ error: "Lançamento não encontrado." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const type = (body.type === "receita" || body.type === "despesa" ? body.type : existing.type) as TxType;
  const date = body.date ? String(body.date) : existing.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Data inválida." }, { status: 400 });
  }

  let amount = existing.amount_cents;
  if (body.amount_cents !== undefined) amount = Math.round(Number(body.amount_cents));
  else if (body.amount !== undefined) {
    const parsed = parseMoneyToCents(String(body.amount));
    if (parsed === null) return NextResponse.json({ error: "Valor inválido." }, { status: 400 });
    amount = parsed;
  }
  if (!Number.isFinite(amount) || amount === 0) {
    return NextResponse.json({ error: "Valor inválido." }, { status: 400 });
  }
  amount = Math.abs(amount);

  const status = (body.status === "previsto" || body.status === "confirmado"
    ? body.status
    : existing.status) as TxStatus;
  const description = body.description !== undefined ? String(body.description).slice(0, 240) : existing.description;

  const validRef = async (table: "categories" | "accounts" | "payment_methods", value: unknown) => {
    if (value === null || value === "") return null;
    if (value === undefined) return null;
    const found = await db
      .prepare(`SELECT id FROM ${table} WHERE id = ? AND user_id = ?`)
      .get(String(value), user.dataUserId);
    return found ? String(value) : null;
  };

  const [category_id, account_id, resolvedMethodId] = await Promise.all([
    body.category_id === undefined
      ? existing.category_id
      : validRef("categories", body.category_id),
    body.account_id === undefined ? existing.account_id : validRef("accounts", body.account_id),
    body.method_id === undefined
      ? existing.method_id
      : validRef("payment_methods", body.method_id),
  ]);
  const method_id = type === "receita" ? null : resolvedMethodId;
  const card = await cardFieldsForTransaction(user.dataUserId, type, date, method_id);

  await db
    .prepare(
      `UPDATE transactions SET type = ?, date = ?, amount_cents = ?, description = ?,
         category_id = ?, account_id = ?, method_id = ?, status = ?, notes = ?,
         invoice_month = ?, due_date = ?,
         updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
       WHERE id = ? AND user_id = ?`
    )
    .run(
      type,
      date,
      amount,
      description,
      category_id,
      account_id,
      method_id,
      status,
      body.notes !== undefined ? (body.notes ? String(body.notes).slice(0, 1000) : null) : existing.notes,
      card.invoice_month,
      card.due_date,
      id,
      user.dataUserId
    );

  revalidateData(CACHE_TAGS.transactions, CACHE_TAGS.cards);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const result = await getDb()
    .prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?")
    .run(id, user.dataUserId);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: "Lançamento não encontrado." }, { status: 404 });
  }
  revalidateData(CACHE_TAGS.transactions, CACHE_TAGS.cards);
  return NextResponse.json({ ok: true });
}
