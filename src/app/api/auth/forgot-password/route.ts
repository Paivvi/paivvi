import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { generateResetCode, hashPassword } from "@/lib/password";
import { sendPasswordResetCode } from "@/lib/mail";
import { isValidEmail, normalizeEmail } from "@/lib/validation";
import type { User } from "@/lib/types";

const RESET_TTL_MINUTES = 15;

// O envio passa pelo Apps Script (Gmail), que pode levar alguns segundos.
export const maxDuration = 30;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normalizeEmail(body?.email);

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
  }

  const generic = {
    ok: true,
    message:
      "Se existir uma conta com esse e-mail, enviamos um código de recuperação. Confira sua caixa de entrada e o spam.",
  };

  const db = getDb();
  const user = await db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get<User>(email);

  if (!user) {
    return NextResponse.json(generic);
  }

  const recent = await db
    .prepare(
      `SELECT id FROM password_resets
       WHERE user_id = ? AND used_at IS NULL
         AND created_at > to_char(now() AT TIME ZONE 'UTC' - interval '60 seconds', 'YYYY-MM-DD HH24:MI:SS')
       LIMIT 1`
    )
    .get(user.id);
  if (recent) {
    return NextResponse.json(generic);
  }

  const code = generateResetCode();
  const id = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000).toISOString();

  await db
    .prepare(
      "DELETE FROM password_resets WHERE user_id = ? AND (used_at IS NOT NULL OR expires_at < ?)"
    )
    .run(user.id, new Date().toISOString());
  await db
    .prepare(
      "INSERT INTO password_resets (id, user_id, code_hash, expires_at) VALUES (?, ?, ?, ?)"
    )
    .run(id, user.id, hashPassword(code), expiresAt);

  const appUrl = (process.env.APP_URL?.trim() || new URL(request.url).origin).replace(/\/+$/, "");
  await sendPasswordResetCode({ to: user.email, name: user.name, code, appUrl });

  return NextResponse.json(generic);
}
