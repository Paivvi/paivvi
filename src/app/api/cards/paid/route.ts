import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { addMonths, monthEnd, monthStart } from "@/lib/dates";
import { cardInvoiceFor, cardInvoiceMonthForDueMonth } from "@/lib/cards";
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

  // O cliente envia o mês de vencimento exibido na tela de Cartões. O registro
  // de fatura paga continua sendo guardado pelo mês de fechamento (invoice_month).
  const invoiceMonth = cardInvoiceMonthForDueMonth(month, method);

  if (!paid) {
    await db
      .prepare(
        "DELETE FROM card_payments WHERE user_id = ? AND method_id = ? AND month = ?"
      )
      .run(user.dataUserId, methodId, invoiceMonth);
    revalidateData(CACHE_TAGS.transactions, CACHE_TAGS.cards);
    return NextResponse.json({ ok: true, confirmed: 0 });
  }

  const candidates = await db
    .prepare(
      `SELECT id, date FROM transactions
       WHERE user_id = ? AND method_id = ? AND type = 'despesa'
         AND date >= ? AND date <= ?`
    )
    .all<{ id: string; date: string }>(
      user.dataUserId,
      methodId,
      monthStart(addMonths(invoiceMonth, -1)),
      monthEnd(invoiceMonth)
    );
  const invoiceIds = candidates
    .filter((row) => cardInvoiceFor(row.date, method).invoiceMonth === invoiceMonth)
    .map((row) => row.id);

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
      invoiceMonth,
      new Date().toISOString()
    );

  if (invoiceIds.length > 0) {
    await db
      .prepare(
        `UPDATE transactions
         SET status = 'confirmado',
             updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
         WHERE user_id = ? AND method_id = ? AND type = 'despesa' AND status = 'previsto'
           AND id = ANY(?::text[])`
      )
      .run(user.dataUserId, methodId, invoiceIds);
  }

  revalidateData(CACHE_TAGS.transactions, CACHE_TAGS.cards);
  return NextResponse.json({ ok: true, confirmed: invoiceIds.length });
}
