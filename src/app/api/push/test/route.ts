import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { queryRows } from "@/lib/db";
import {
  pushConfigured,
  removeSubscription,
  sendPush,
  type StoredSubscription,
} from "@/lib/push";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  if (!pushConfigured()) {
    return NextResponse.json(
      { error: "Os avisos ainda não estão configurados no servidor." },
      { status: 503 }
    );
  }

  const subscriptions = await queryRows<StoredSubscription>(
    `SELECT id, user_id, endpoint, p256dh, auth, last_notified_on
     FROM push_subscriptions
     WHERE user_id = ?`,
    [user.authId]
  );

  if (subscriptions.length === 0) {
    return NextResponse.json(
      { error: "Nenhum aparelho ativado. Ative os avisos neste aparelho primeiro." },
      { status: 400 }
    );
  }

  let sent = 0;
  for (const subscription of subscriptions) {
    try {
      await sendPush(subscription, {
        title: "Paivvi",
        body: "Aviso de teste: os lembretes de contas estão funcionando neste aparelho.",
        url: "/config",
        tag: "paivvi-test",
      });
      sent += 1;
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await removeSubscription(subscription.id);
      }
    }
  }

  if (sent === 0) {
    return NextResponse.json(
      { error: "Não foi possível entregar o aviso. Desative e ative os avisos novamente." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, sent });
}
