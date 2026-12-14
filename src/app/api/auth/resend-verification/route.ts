import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createEmailCode, hasPendingSignup } from "@/lib/email-verification";
import { sendEmailVerificationCode } from "@/lib/mail";
import { normalizeEmail } from "@/lib/validation";

export const maxDuration = 30;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normalizeEmail(body?.email);
  if (!email) return NextResponse.json({ error: "Informe o e-mail." }, { status: 400 });

  const user = await getDb()
    .prepare("SELECT id, name, email FROM users WHERE email = ?")
    .get<{ id: string; name: string; email: string }>(email);

  // Resposta genérica para não revelar quais e-mails estão cadastrados.
  if (!user || !(await hasPendingSignup(user.id))) {
    return NextResponse.json({ ok: true, notice: "Se houver uma confirmação pendente, enviamos um novo código." });
  }

  const created = await createEmailCode({ userId: user.id, email, purpose: "signup" });
  if (!created.code) {
    return NextResponse.json({
      ok: true,
      notice: "Você já recebeu um código. Aguarde um minuto antes de pedir outro.",
    });
  }

  const appUrl = (process.env.APP_URL?.trim() || new URL(request.url).origin).replace(/\/+$/, "");
  const sent = await sendEmailVerificationCode({
    to: email,
    name: user.name,
    code: created.code,
    purpose: "signup",
    appUrl,
  });

  return NextResponse.json({
    ok: true,
    notice: sent.sent || sent.reason === "not_configured"
      ? "Enviamos um novo código de confirmação."
      : "Não conseguimos enviar o e-mail. Tente novamente em instantes.",
  });
}
