import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { parseMoneyToCents } from "@/lib/money";
import type { RecurringRule } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

async function refBelongsToUser(
  table: "categories" | "accounts" | "payment_methods",
  id: unknown,
  userId: string
): Promise<string | null> {
  if (id === null || id === "") return null;
  const row = await getDb()
    .prepare(`SELECT id FROM ${table} WHERE id = ? AND user_id = ?`)
    .get<{ id: string }>(String(id), userId);
  return row ? row.id : null;
}

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const db = getDb();
  const existing = await db
    .prepare("SELECT * FROM recurring_rules WHERE id = ? AND user_id = ?")
    .get<RecurringRule>(id, user.dataUserId);
  if (!existing) return NextResponse.json({ error: "Conta recorrente não encontrada." }, { status: 404 });

  const type = body.type === "receita" || body.type === "despesa" ? body.type : existing.type;
  const description =
    body.description !== undefined
      ? String(body.description).trim().slice(0, 240)
      : existing.description;
  if (!description) return NextResponse.json({ error: "Informe a descrição." }, { status: 400 });

  let amount = existing.amount_cents;
  if (typeof body.amount_cents === "number") amount = Math.round(body.amount_cents);
  else if (body.amount !== undefined) {
    const parsed = parseMoneyToCents(String(body.amount));
    if (parsed === null) return NextResponse.json({ error: "Valor inválido." }, { status: 400 });
    amount = parsed;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Informe um valor maior que zero." }, { status: 400 });
  }

  const categoryId =
    body.category_id === undefined
      ? existing.category_id
      : await refBelongsToUser("categories", body.category_id, user.dataUserId);
  const accountId =
    body.account_id === undefined
      ? existing.account_id
      : await refBelongsToUser("accounts", body.account_id, user.dataUserId);
  const rawMethodId =
    body.method_id === undefined
      ? existing.method_id
      : await refBelongsToUser("payment_methods", body.method_id, user.dataUserId);
  const methodId = type === "receita" ? null : rawMethodId;
  const nextDate =
    body.next_date === undefined
      ? existing.next_date
      : /^\d{4}-\d{2}-\d{2}$/.test(String(body.next_date))
        ? String(body.next_date)
        : null;

  await db
    .prepare(
      `UPDATE recurring_rules SET type = ?, amount_cents = ?, description = ?,
         category_id = ?, account_id = ?, method_id = ?, next_date = ?, active = ?
       WHERE id = ? AND user_id = ?`
    )
    .run(
      type,
      Math.abs(amount),
      description,
      categoryId,
      accountId,
      methodId,
      nextDate,
      body.active === undefined ? existing.active : body.active ? 1 : 0,
      id,
      user.dataUserId
    );

  revalidateData(CACHE_TAGS.recurring, CACHE_TAGS.lookups);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const result = await getDb()
    .prepare("DELETE FROM recurring_rules WHERE id = ? AND user_id = ?")
    .run(id, user.dataUserId);
  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: "Conta recorrente não encontrada." }, { status: 404 });
  }
  revalidateData(CACHE_TAGS.recurring, CACHE_TAGS.lookups);
  return NextResponse.json({ ok: true });
}
