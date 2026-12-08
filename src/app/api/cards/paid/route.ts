import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { monthEnd, monthStart } from "@/lib/dates";
import type { PaymentMethod } from "@/lib/types";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const methodId = String(body?.methodId ?? "");
  const month = String(body?.month ?? "");
  const paid = body?.paid !== false;

  if (!methodId || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: "Cartão ou mês inválido." }, { status: 400 });
  }

  const db = getDb();
  const method = await db
    .prepare(
      "SELECT * FROM payment_methods WHERE id = ? AND user_id = ? AND is_credit_card = 1"
    )
    .get<PaymentMethod>(methodId, user.dataUserId);
  if (!method) {
    return NextResponse.json({ error: "Cartão não encontrado." }, { status: 404 });
  }

  if (!paid) {
    await db
      .prepare(
        "DELETE FROM card_payments WHERE user_id = ? AND method_id = ? AND month = ?"
      )
      .run(user.dataUserId, methodId, month);
    return NextResponse.json({ ok: true, confirmed: 0 });
  }

  await db
    .prepare(
      `INSERT INTO card_payments (user_id, method_id, month, paid_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, method_id, month)
       DO UPDATE SET paid_at = EXCLUDED.paid_at`
    )
    .run(
      user.dataUserId,
      methodId,
      month,
      new Date().toISOString()
    );

  const result = await db
    .prepare(
      `UPDATE transactions
       SET status = 'confirmado',
           updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
       WHERE user_id = ? AND method_id = ? AND type = 'despesa' AND status = 'previsto'
         AND date >= ? AND date <= ?`
    )
    .run(user.dataUserId, methodId, monthStart(month), monthEnd(month));

  return NextResponse.json({ ok: true, confirmed: Number(result.changes) });
}
