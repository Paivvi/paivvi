import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { emailDomainProblem } from "@/lib/email-domain";
import {
  createEmailCode,
  hasPendingSignup,
  type VerificationPurpose,
} from "@/lib/email-verification";
import { sendEmailVerificationCode } from "@/lib/mail";
import { hashPassword, newToken, verifyPassword } from "@/lib/password";
import { seedDefaults } from "@/lib/seed";
import { nameProblem, normalizeEmail, passwordProblem } from "@/lib/validation";

export const maxDuration = 30;

const PURPOSE: VerificationPurpose = "signup";

function appUrlFrom(request: Request): string {
  return (process.env.APP_URL?.trim() || new URL(request.url).origin).replace(/\/+$/, "");
}

async function issueCode(input: {
  userId: string;
  email: string;
  name: string;
  appUrl: string;
}) {
  const created = await createEmailCode({
    userId: input.userId,
    email: input.email,
    purpose: PURPOSE,
  });
  if (!created.code) return null;

  const sent = await sendEmailVerificationCode({
    to: input.email,
    name: input.name,
    code: created.code,
    purpose: PURPOSE,
    appUrl: input.appUrl,
  });
  return sent.sent || sent.reason === "not_configured";
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim();
  const email = normalizeEmail(body?.email);
  const password = String(body?.password ?? "");

  const nameError = nameProblem(name);
  if (nameError) return NextResponse.json({ error: nameError }, { status: 400 });

  const emailError = emailDomainProblem(email);
  if (emailError) return NextResponse.json({ error: emailError }, { status: 400 });

  const passwordError = passwordProblem(password);
  if (passwordError) return NextResponse.json({ error: passwordError }, { status: 400 });

  const db = getDb();
  const existing = await db
    .prepare("SELECT id, name, password_hash FROM users WHERE email = ?")
    .get<{ id: string; name: string; password_hash: string }>(email);
  const appUrl = appUrlFrom(request);

  if (existing) {
    const pending = await hasPendingSignup(existing.id);
    if (!pending || !verifyPassword(password, existing.password_hash)) {
      return NextResponse.json({ error: "Já existe uma conta com esse e-mail." }, { status: 409 });
    }
    const sent = await issueCode({
      userId: existing.id,
      email,
      name: existing.name,
      appUrl,
    });
    if (sent === null) {
      return NextResponse.json({
        ok: true,
        verificationSent: false,
        notice: "Você já recebeu um código. Confira sua caixa de entrada ou aguarde um minuto.",
      });
    }
    return NextResponse.json({
      ok: true,
      verificationSent: sent,
      notice: sent
        ? "Enviamos um novo código de confirmação."
        : "Não conseguimos enviar o e-mail. Use “Reenviar código” para tentar de novo.",
    });
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      "INSERT INTO users (id, name, email, password_hash, capture_token) VALUES (?, ?, ?, ?, ?)"
    )
    .run(id, name, email, hashPassword(password), newToken(16));

  await seedDefaults(id);

  const sent = await issueCode({ userId: id, email, name, appUrl });
  return NextResponse.json({
    ok: true,
    verificationSent: sent ?? false,
    notice: sent
      ? "Enviamos um código de confirmação para o seu e-mail."
      : "Conta criada, mas não conseguimos enviar o e-mail. Use “Reenviar código” para tentar de novo.",
  });
}
