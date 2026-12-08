import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword, newToken } from "@/lib/password";
import { seedDefaults } from "@/lib/seed";
import { isValidEmail, nameProblem, normalizeEmail, passwordProblem } from "@/lib/validation";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim();
  const email = normalizeEmail(body?.email);
  const password = String(body?.password ?? "");

  const nameError = nameProblem(name);
  if (nameError) {
    return NextResponse.json({ error: nameError }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
  }
  const passwordError = passwordProblem(password);
  if (passwordError) {
    return NextResponse.json({ error: passwordError }, { status: 400 });
  }

  const db = getDb();
  const exists = await db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (exists) {
    return NextResponse.json({ error: "Já existe uma conta com esse e-mail." }, { status: 409 });
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      "INSERT INTO users (id, name, email, password_hash, capture_token) VALUES (?, ?, ?, ?, ?)"
    )
    .run(id, name, email, hashPassword(password), newToken(16));

  await seedDefaults(id);
  await createSession(id);

  return NextResponse.json({ ok: true });
}
