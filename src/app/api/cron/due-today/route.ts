import { NextResponse } from "next/server";
import { queryRows } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getDueToday } from "@/lib/queries";
import {
  markNotified,
  pushConfigured,
  removeSubscription,
  sendPush,
  type StoredSubscription,
} from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  if (!pushConfigured()) {
    return NextResponse.json({ error: "Push não configurado." }, { status: 503 });
  }

  const today = todayISO();
  const subscriptions = await queryRows<
    StoredSubscription & { household_id: string | null }
  >(
    `SELECT ps.id, ps.user_id, ps.endpoint, ps.p256dh, ps.auth, ps.last_notified_on,
            u.household_id
     FROM push_subscriptions ps
     JOIN users u ON u.id = ps.user_id`
  );

  const dueCache = new Map<string, { count: number; total: number }>();
  let sent = 0;
  let removed = 0;

  for (const subscription of subscriptions) {
    if (subscription.last_notified_on === today) continue;

    const dataUserId = subscription.household_id || subscription.user_id;
    let due = dueCache.get(dataUserId);
    if (!due) {
      due = await getDueToday(dataUserId);
      dueCache.set(dataUserId, due);
    }
    if (due.count <= 0) continue;

    const body =
      due.count === 1
        ? `Você tem 1 conta para pagar hoje, no total de ${formatBRL(due.total)}.`
        : `Você tem ${due.count} contas para pagar hoje, no total de ${formatBRL(due.total)}.`;

    try {
      await sendPush(subscription, {
        title: "Conta para pagar hoje",
        body,
        url: "/despesas",
        tag: `paivvi-due-${today}`,
      });
      await markNotified(subscription.id, today);
      sent += 1;
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await removeSubscription(subscription.id);
        removed += 1;
      }
    }
  }

  return NextResponse.json({ ok: true, checked: subscriptions.length, sent, removed });
}
