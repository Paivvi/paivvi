import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { parseMoneyToCents } from "@/lib/money";

async function refBelongsToUser(
  table: "categories" | "accounts" | "payment_methods",
  id: unknown,
  userId: string
): Promise<string | null> {
  if (!id) return null;
  const row = await getDb()
    .prepare(`SELECT id FROM ${table} WHERE id = ? AND user_id = ?`)
    .get<{ id: string }>(String(id), userId);
  return row ? row.id : null;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const type = body?.type === "receita" ? "receita" : body?.type === "despesa" ? "despesa" : null;
  if (!type) return NextResponse.json({ error: "Tipo inválido." }, { status: 400 });

  const amount =
    typeof body?.amount_cents === "number"
      ? Math.round(body.amount_cents)
      : parseMoneyToCents(String(body?.amount ?? ""));
  if (amount === null || !Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Informe um valor maior que zero." }, { status: 400 });
  }

  const description = String(body?.description ?? "").trim().slice(0, 240);
  if (!description) return NextResponse.json({ error: "Informe a descrição." }, { status: 400 });

  const [categoryId, accountId, rawMethodId] = await Promise.all([
    refBelongsToUser("categories", body?.category_id, user.dataUserId),
    refBelongsToUser("accounts", body?.account_id, user.dataUserId),
    refBelongsToUser("payment_methods", body?.method_id, user.dataUserId),
  ]);
  const methodId = type === "receita" ? null : rawMethodId;
  const nextDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.next_date ?? ""))
    ? String(body?.next_date)
    : null;

  const id = crypto.randomUUID();
  await getDb()
    .prepare(
      `INSERT INTO recurring_rules
        (id, user_id, type, amount_cents, description, category_id, account_id, method_id, frequency, next_date, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      user.dataUserId,
      type,
      Math.abs(amount),
      description,
      categoryId,
      accountId,
      methodId,
      "mensal",
      nextDate,
      body?.active === false ? 0 : 1
    );

  revalidateData(CACHE_TAGS.recurring, CACHE_TAGS.lookups);
  return NextResponse.json({ ok: true, id });
}
