import { NextResponse } from "next/server";
import { getCurrentUser, userByCaptureToken } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { getPendingInbox } from "@/lib/queries";
import { parseCapture } from "@/lib/parse-capture";
import type { SessionUser } from "@/lib/types";

async function resolveUser(request: Request): Promise<SessionUser | null> {
  const session = await getCurrentUser();
  if (session) return session;

  const url = new URL(request.url);
  const auth = request.headers.get("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const token =
    request.headers.get("x-capture-token") ?? url.searchParams.get("token") ?? bearer;
  return token ? await userByCaptureToken(token) : null;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  return NextResponse.json({ items: await getPendingInbox(user.dataUserId) });
}

export async function POST(request: Request) {
  const user = await resolveUser(request);
  if (!user) return NextResponse.json({ error: "Token inválido." }, { status: 401 });

  const contentType = request.headers.get("content-type") ?? "";
  let text = "";

  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    text = String(body?.text ?? body?.raw_text ?? body?.message ?? "");
  } else {
    text = await request.text();
  }

  if (!text.trim()) {
    return NextResponse.json({ error: "Envie o texto da notificação." }, { status: 400 });
  }

  const parsed = parseCapture(text);
  const id = crypto.randomUUID();
  await getDb()
    .prepare(
      "INSERT INTO inbox (id, user_id, raw_text, parsed_amount_cents, parsed_type, parsed_date) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(id, user.dataUserId, parsed.raw_text, parsed.amount_cents, parsed.type, parsed.date);

  revalidateData(CACHE_TAGS.inbox);
  return NextResponse.json({ ok: true, id, parsed });
}
