import { NextResponse } from "next/server";
import { getCurrentUser, userByCaptureToken } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { getPendingInbox } from "@/lib/queries";
import { parseCapture } from "@/lib/parse-capture";
import type { SessionUser } from "@/lib/types";

export const dynamic = "force-dynamic";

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

async function createCapture(user: SessionUser, text: string) {
  const parsed = parseCapture(text);

  // Notificações sem valor (marketing, lembretes etc.) não viram captura.
  if (parsed.amount_cents === null || parsed.amount_cents <= 0) {
    return { id: null, parsed, ignored: true as const };
  }

  const id = crypto.randomUUID();
  await getDb()
    .prepare(
      "INSERT INTO inbox (id, user_id, raw_text, parsed_amount_cents, parsed_type, parsed_date) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(id, user.dataUserId, parsed.raw_text, parsed.amount_cents, parsed.type, parsed.date);

  revalidateData(CACHE_TAGS.inbox);
  return { id, parsed, ignored: false as const };
}

function buildCaptureText(fields: {
  text?: unknown;
  app?: unknown;
  title?: unknown;
  subtitle?: unknown;
  date?: unknown;
}): string {
  const text = typeof fields.text === "string" ? fields.text : "";
  const app = typeof fields.app === "string" ? fields.app : "";
  const title = typeof fields.title === "string" ? fields.title : "";
  const subtitle = typeof fields.subtitle === "string" ? fields.subtitle : "";
  const date = typeof fields.date === "string" ? fields.date : "";

  // Mantém compatibilidade com atalhos antigos (só "text") e aceita campos
  // separados (app/título/corpo/data), úteis para identificar banco/cartão.
  // O corpo vem primeiro para não poluir a descrição extraída; app/título/data
  // entram como contexto para casar banco/forma de pagamento e data.
  const parts = [text, title, subtitle, app, date ? `Data: ${date}` : ""]
    .map((value) => value.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(part);
  }
  return unique.join("\n").slice(0, 2000);
}

function textFromRequest(body: Record<string, unknown> | null): string {
  return buildCaptureText({
    text: body?.text ?? body?.raw_text ?? body?.message ?? body?.body,
    app: body?.app ?? body?.app_name ?? body?.package,
    title: body?.title,
    subtitle: body?.subtitle ?? body?.subtext,
    date: body?.date ?? body?.data ?? body?.when,
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const queryText =
    url.searchParams.get("text") ??
    url.searchParams.get("raw_text") ??
    url.searchParams.get("message");

  // Alguns apps de automação só conseguem fazer GET. Nesse caso, o texto pode
  // vir na própria URL e vira uma captura pendente, como no POST.
  if (queryText !== null) {
    const user = await resolveUser(request);
    if (!user) return NextResponse.json({ error: "Token inválido." }, { status: 401 });
    const captureText = buildCaptureText({
      text: queryText,
      app: url.searchParams.get("app") ?? url.searchParams.get("app_name"),
      title: url.searchParams.get("title"),
      subtitle: url.searchParams.get("subtitle") ?? url.searchParams.get("subtext"),
      date: url.searchParams.get("date") ?? url.searchParams.get("data"),
    });
    if (!captureText.trim()) {
      return NextResponse.json({ error: "Envie o texto da notificação." }, { status: 400 });
    }
    const created = await createCapture(user, captureText);
    return NextResponse.json({ ok: true, ...created });
  }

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
    text = textFromRequest(body);
  } else {
    text = await request.text();
  }

  if (!text.trim()) {
    return NextResponse.json({ error: "Envie o texto da notificação." }, { status: 400 });
  }

  const created = await createCapture(user, text);
  return NextResponse.json({ ok: true, ...created });
}
