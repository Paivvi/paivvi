import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hasPendingSignup } from "@/lib/email-verification";
import { verifyPassword } from "@/lib/password";
import { normalizeEmail } from "@/lib/validation";
import type { User } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normalizeEmail(body?.email);
  const password = String(body?.password ?? "");

  if (!email || !password) {
    return NextResponse.json({ error: "Informe e-mail e senha." }, { status: 400 });
  }

  const user = await getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .get<User>(email);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json({ error: "E-mail ou senha incorretos." }, { status: 401 });
  }

  if (await hasPendingSignup(user.id)) {
    return NextResponse.json(
      {
        error: "Confirme seu e-mail para entrar. Enviamos um código de verificação.",
        verificationRequired: true,
        email,
      },
      { status: 403 }
    );
  }

  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
