import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { isCashMethod } from "@/lib/payment-methods";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });
  if (isCashMethod({ name })) {
    return NextResponse.json(
      { error: "A forma À vista já existe e é obrigatória." },
      { status: 400 }
    );
  }

  const isCreditCard = body?.is_credit_card ? 1 : 0;
  const closingDay =
    body?.closing_day !== undefined && body.closing_day !== null && body.closing_day !== ""
      ? Math.min(31, Math.max(1, Math.round(Number(body.closing_day))))
      : null;
  const dueDay =
    body?.due_day !== undefined && body.due_day !== null && body.due_day !== ""
      ? Math.min(31, Math.max(1, Math.round(Number(body.due_day))))
      : null;

  const db = getDb();
  const maxRow = await db
    .prepare("SELECT COALESCE(MAX(sort_order), -1) AS max FROM payment_methods WHERE user_id = ?")
    .get<{ max: number }>(user.dataUserId);
  const id = crypto.randomUUID();
  await db
    .prepare(
      "INSERT INTO payment_methods (id, user_id, name, is_credit_card, closing_day, due_day, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .run(
      id,
      user.dataUserId,
      name.slice(0, 60),
      isCreditCard,
      closingDay,
      dueDay,
      Number(maxRow?.max ?? -1) + 1
    );

  revalidateData(CACHE_TAGS.lookups, CACHE_TAGS.cards);
  return NextResponse.json({ ok: true, id });
}
