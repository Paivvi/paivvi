import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { verifyEmailCode } from "@/lib/email-verification";
import { isValidResetCode, normalizeEmail, normalizeResetCode } from "@/lib/validation";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normalizeEmail(body?.email);
  const code = normalizeResetCode(body?.code);

  if (!email || !isValidResetCode(code)) {
    return NextResponse.json({ error: "Informe o código de 6 dígitos." }, { status: 400 });
  }

  const user = await getDb()
    .prepare("SELECT id, email FROM users WHERE email = ?")
    .get<{ id: string; email: string }>(email);
  if (!user) {
    return NextResponse.json({ error: "Código inválido ou expirado." }, { status: 400 });
  }

  const match = await verifyEmailCode({ email, purpose: "signup", code, userId: user.id });
  if (!match) {
    return NextResponse.json({ error: "Código inválido ou expirado." }, { status: 400 });
  }

  await getDb()
    .prepare("UPDATE users SET email_verified_at = ? WHERE id = ? AND email = ?")
    .run(new Date().toISOString(), user.id, email);

  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
