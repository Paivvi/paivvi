import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });

  const id = crypto.randomUUID();
  await getDb()
    .prepare("INSERT INTO payment_methods (id, user_id, name) VALUES (?, ?, ?)")
    .run(id, user.dataUserId, name.slice(0, 60));

  return NextResponse.json({ ok: true, id });
}
