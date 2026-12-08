import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { isValidEmail, nameProblem, normalizeEmail, passwordProblem } from "@/lib/validation";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim();
  const email = normalizeEmail(body?.email);
  const currentPassword = String(body?.currentPassword ?? "");
  const newPassword = String(body?.newPassword ?? "");

  if (!verifyPassword(currentPassword, user.password_hash)) {
    return NextResponse.json({ error: "Senha atual incorreta." }, { status: 401 });
  }

  const nameError = nameProblem(name);
  if (nameError) {
    return NextResponse.json({ error: nameError }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
  }

  let passwordHash = user.password_hash;
  if (newPassword) {
    const passwordError = passwordProblem(newPassword);
    if (passwordError) {
      return NextResponse.json({ error: passwordError }, { status: 400 });
    }
    passwordHash = hashPassword(newPassword);
  }

  const db = getDb();
  const taken = await db
    .prepare("SELECT id FROM users WHERE email = ? AND id <> ?")
    .get<{ id: string }>(email, user.id);
  if (taken) {
    return NextResponse.json({ error: "Já existe uma conta com esse e-mail." }, { status: 409 });
  }

  await db
    .prepare("UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ?")
    .run(name, email, passwordHash, user.id);

  return NextResponse.json({ ok: true, name, email });
}
