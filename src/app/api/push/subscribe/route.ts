import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { pushConfigured } from "@/lib/push";

interface SubscriptionBody {
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
  action?: string;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  if (!pushConfigured()) {
    return NextResponse.json(
      { error: "Os avisos ainda não estão configurados no servidor." },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => null)) as SubscriptionBody | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const db = getDb();

  if (body.action === "unsubscribe") {
    if (body.endpoint) {
      await db
        .prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?")
        .run(user.authId, body.endpoint);
    } else {
      await db.prepare("DELETE FROM push_subscriptions WHERE user_id = ?").run(user.authId);
    }
    return NextResponse.json({ ok: true });
  }

  const endpoint = String(body.endpoint ?? "").trim();
  const p256dh = String(body.keys?.p256dh ?? "").trim();
  const auth = String(body.keys?.auth ?? "").trim();

  if (!endpoint || !endpoint.startsWith("https://") || !p256dh || !auth) {
    return NextResponse.json({ error: "Assinatura inválida." }, { status: 400 });
  }

  await db
    .prepare(
      `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         p256dh = EXCLUDED.p256dh,
         auth = EXCLUDED.auth`
    )
    .run(crypto.randomUUID(), user.authId, endpoint, p256dh, auth);

  return NextResponse.json({ ok: true });
}
