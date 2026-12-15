import { NextResponse } from "next/server";
import { destroyCurrentSession, getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emailDomainProblem } from "@/lib/email-domain";
import {
  createEmailCode,
  ensureEmailVerificationSchema,
  verifyEmailCode,
} from "@/lib/email-verification";
import { sendEmailVerificationCode } from "@/lib/mail";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  isValidResetCode,
  nameProblem,
  normalizeEmail,
  normalizeResetCode,
  passwordProblem,
} from "@/lib/validation";

export const maxDuration = 30;

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  }
  await ensureEmailVerificationSchema();

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim();
  const email = normalizeEmail(body?.email);
  const currentPassword = String(body?.currentPassword ?? "");
  const newPassword = String(body?.newPassword ?? "");
  const emailCode = normalizeResetCode(body?.emailCode);
  const changingEmail = email !== normalizeEmail(user.email);

  if (!verifyPassword(currentPassword, user.password_hash)) {
    return NextResponse.json({ error: "Senha atual incorreta." }, { status: 401 });
  }

  const nameError = nameProblem(name);
  if (nameError) return NextResponse.json({ error: nameError }, { status: 400 });

  if (!email) {
    return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
  }
  if (changingEmail) {
    const emailError = emailDomainProblem(email);
    if (emailError) return NextResponse.json({ error: emailError }, { status: 400 });
  }

  let passwordHash = user.password_hash;
  if (newPassword) {
    const passwordError = passwordProblem(newPassword);
    if (passwordError) return NextResponse.json({ error: passwordError }, { status: 400 });
    passwordHash = hashPassword(newPassword);
  }

  const db = getDb();
  const taken = await db
    .prepare("SELECT id FROM users WHERE email = ? AND id <> ?")
    .get<{ id: string }>(email, user.authId);
  if (taken) {
    return NextResponse.json({ error: "Já existe uma conta com esse e-mail." }, { status: 409 });
  }

  if (changingEmail && !emailCode) {
    const created = await createEmailCode({
      userId: user.authId,
      email,
      purpose: "email_change",
    });
    if (created.code) {
      const appUrl = (process.env.APP_URL?.trim() || new URL(request.url).origin).replace(/\/+$/, "");
      const sent = await sendEmailVerificationCode({
        to: email,
        name,
        code: created.code,
        purpose: "email_change",
        appUrl,
      });
      if (!sent.sent && sent.reason !== "not_configured") {
        return NextResponse.json({
          error: "Não conseguimos enviar o código. Tente novamente em instantes.",
        }, { status: 502 });
      }
    }

    return NextResponse.json({
      ok: false,
      verificationRequired: true,
      error:
        created.code === null
          ? "Você já recebeu um código. Confira o novo e-mail ou aguarde um minuto."
          : "Código enviado para o novo e-mail. Informe o código para concluir.",
    });
  }

  if (changingEmail) {
    if (!isValidResetCode(emailCode)) {
      return NextResponse.json({ error: "Informe o código de 6 dígitos." }, { status: 400 });
    }
    const match = await verifyEmailCode({
      email,
      purpose: "email_change",
      code: emailCode,
      userId: user.authId,
    });
    if (!match) {
      return NextResponse.json({ error: "Código inválido ou expirado." }, { status: 400 });
    }
  }

  await db
    .prepare(
      `UPDATE users
       SET name = ?, email = ?, password_hash = ?, email_verified_at = ?
       WHERE id = ?`
    )
    .run(name, email, passwordHash, changingEmail ? new Date().toISOString() : user.email_verified_at ?? null, user.authId);

  return NextResponse.json({ ok: true, name, email, verificationRequired: false });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const password = String(body?.password ?? "");
  if (!password) {
    return NextResponse.json({ error: "Informe sua senha para confirmar." }, { status: 400 });
  }
  if (!verifyPassword(password, user.password_hash)) {
    return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
  }

  const db = getDb();
  if (user.isOwner) {
    const member = await db
      .prepare("SELECT id FROM users WHERE household_id = ? LIMIT 1")
      .get<{ id: string }>(user.dataUserId);
    if (member) {
      return NextResponse.json(
        {
          error:
            "Você é o dono da família e ainda há membros. Para excluir sua conta sem perder os dados compartilhados, transfira a titularidade para outro membro em Ajustes > Família. Se preferir, remova os membros antes de excluir.",
        },
        { status: 409 }
      );
    }
  }

  await db.prepare("DELETE FROM users WHERE id = ?").run(user.authId);
  await destroyCurrentSession();
  return NextResponse.json({ ok: true });
}
