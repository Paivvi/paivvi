import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  isValidEmail,
  isValidResetCode,
  normalizeEmail,
  normalizeResetCode,
  passwordProblem,
} from "@/lib/validation";
import type { User } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normalizeEmail(body?.email);
  const code = normalizeResetCode(body?.code);
  const password = String(body?.password ?? "");

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
  }
  if (!isValidResetCode(code)) {
    return NextResponse.json({ error: "Informe o código de 6 dígitos." }, { status: 400 });
  }
  const passwordError = passwordProblem(password);
  if (passwordError) {
    return NextResponse.json({ error: passwordError }, { status: 400 });
  }

  const db = getDb();
  const user = await db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get<User>(email);

  if (!user) {
    return NextResponse.json({ error: "Código inválido ou expirado." }, { status: 401 });
  }

  const resets = await db
    .prepare(
      `SELECT id, code_hash, expires_at FROM password_resets
       WHERE user_id = ? AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 5`
    )
    .all<{ id: string; code_hash: string; expires_at: string }>(user.id);

  const now = Date.now();
  const match = resets.find((row) => {
    const expires = new Date(row.expires_at).getTime();
    if (!Number.isFinite(expires) || expires < now) return false;
    return verifyPassword(code, row.code_hash);
  });

  if (!match) {
    return NextResponse.json({ error: "Código inválido ou expirado." }, { status: 401 });
  }

  await db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
    hashPassword(password),
    user.id
  );
  await db.prepare("UPDATE password_resets SET used_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    match.id
  );
  await db
    .prepare("DELETE FROM password_resets WHERE user_id = ? AND id <> ? AND used_at IS NULL")
    .run(user.id, match.id);
  await db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);

  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
