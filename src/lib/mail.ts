type SendResult = { sent: boolean; reason?: string };

type MailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

const BUTTON_STYLE =
  "display:inline-block;padding:12px 18px;border-radius:10px;background:#2a5059;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function appUrlFrom(value?: string): string {
  return (value ?? process.env.APP_URL ?? "").trim().replace(/\/+$/, "");
}

function senderName(): string {
  return process.env.MAIL_FROM_NAME?.trim() || "Paivvi";
}

/**
 * Envia e-mail através do Google Apps Script (Gmail).
 *
 * O script (`scripts/google-apps-script-mail.gs`) roda na conta Google do dono
 * do projeto e usa `MailApp.sendEmail`, então o remetente é o próprio Gmail da
 * conta — sem domínio próprio e sem provedor pago.
 */
async function sendMail(input: MailInput): Promise<SendResult> {
  const url = process.env.MAIL_WEBHOOK_URL?.trim();
  const secret = process.env.MAIL_WEBHOOK_SECRET?.trim();

  if (!url || !secret) {
    console.warn(
      `[mail] MAIL_WEBHOOK_URL/MAIL_WEBHOOK_SECRET não configurados. E-mail para ${input.to} não enviado.`
    );
    return { sent: false, reason: "not_configured" };
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret,
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
        name: senderName(),
        replyTo: input.replyTo,
      }),
      signal: AbortSignal.timeout(25_000),
    });

    const raw = await res.text().catch(() => "");
    let data: { ok?: boolean; error?: string } | null = null;
    try {
      data = raw ? (JSON.parse(raw) as { ok?: boolean; error?: string }) : null;
    } catch {
      // O Apps Script pode responder HTML quando a implantação está errada.
    }

    if (!res.ok || data?.ok !== true) {
      const detail = data?.error ?? raw.slice(0, 300);
      console.error("[mail] Falha ao enviar e-mail:", res.status, detail);
      return { sent: false, reason: "send_failed" };
    }

    return { sent: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[mail] Erro de rede ao enviar e-mail:", message);
    return { sent: false, reason: "network" };
  }
}

export async function sendPasswordResetCode(input: {
  to: string;
  name: string;
  code: string;
  appUrl?: string;
}): Promise<SendResult> {
  const subject = "Seu código de recuperação — Paivvi";
  const safeName = escapeHtml(input.name || "Olá");
  const safeCode = escapeHtml(input.code);
  const appUrl = appUrlFrom(input.appUrl);
  const loginUrl = appUrl ? `${appUrl}/login` : "";
  const button = loginUrl
    ? `<p style="margin:0 0 16px"><a href="${escapeHtml(loginUrl)}" style="${BUTTON_STYLE}">Abrir o Paivvi</a></p>`
    : "";

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f172a">
      <h2 style="margin:0 0 12px;font-size:20px;color:#15353d">Recuperação de senha</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6">Olá, ${safeName}.</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6">Use este código para criar uma nova senha no app <strong>Paivvi</strong>:</p>
      <div style="margin:0 0 16px;padding:16px;border-radius:12px;background:#f2fbfb;border:1px solid #56c4c8;text-align:center">
        <span style="font-size:32px;font-weight:700;letter-spacing:8px;color:#2a5059">${safeCode}</span>
      </div>
      ${button}
      <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#475569">O código vale por <strong>15 minutos</strong> e só pode ser usado uma vez.</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569">Se você não pediu isso, ignore este e-mail. Sua senha atual continua a mesma.</p>
    </div>
  `.trim();

  const text = [
    `Olá, ${input.name || ""}.`,
    "",
    "Seu código de recuperação do app Paivvi é:",
    input.code,
    "",
    "O código vale por 15 minutos e só pode ser usado uma vez.",
    ...(loginUrl ? [`Abra o app: ${loginUrl}`] : []),
    "Se você não pediu isso, ignore este e-mail.",
  ].join("\n");

  const result = await sendMail({ to: input.to, subject, html, text });

  if (result.reason === "not_configured" && process.env.NODE_ENV !== "production") {
    console.warn(`[mail] Código de recuperação para ${input.to}: ${input.code}`);
  }

  return result;
}

export async function sendEmailVerificationCode(input: {
  to: string;
  name: string;
  code: string;
  purpose: "signup" | "email_change";
  appUrl?: string;
}): Promise<SendResult> {
  const subject =
    input.purpose === "signup"
      ? "Confirme seu e-mail — Paivvi"
      : "Confirme a troca de e-mail — Paivvi";
  const safeName = escapeHtml(input.name || "Olá");
  const safeCode = escapeHtml(input.code);
  const appUrl = appUrlFrom(input.appUrl);
  const targetUrl = appUrl ? `${appUrl}${input.purpose === "signup" ? "/login" : "/config"}` : "";
  const button = targetUrl
    ? `<p style="margin:0 0 16px"><a href="${escapeHtml(targetUrl)}" style="${BUTTON_STYLE}">Abrir o Paivvi</a></p>`
    : "";
  const detail =
    input.purpose === "signup"
      ? "Use este código para confirmar seu e-mail e entrar no app Paivvi:"
      : "Use este código para confirmar o novo e-mail da sua conta no Paivvi:";

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f172a">
      <h2 style="margin:0 0 12px;font-size:20px;color:#15353d">Confirmação de e-mail</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6">Olá, ${safeName}.</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6">${detail}</p>
      <div style="margin:0 0 16px;padding:16px;border-radius:12px;background:#f2fbfb;border:1px solid #56c4c8;text-align:center">
        <span style="font-size:32px;font-weight:700;letter-spacing:8px;color:#2a5059">${safeCode}</span>
      </div>
      ${button}
      <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#475569">O código vale por <strong>15 minutos</strong> e só pode ser usado uma vez.</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569">Se você não pediu isso, ignore este e-mail.</p>
    </div>
  `.trim();

  const text = [
    `Olá, ${input.name || ""}.`,
    "",
    detail,
    input.code,
    "",
    "O código vale por 15 minutos e só pode ser usado uma vez.",
    ...(targetUrl ? [`Abra o app: ${targetUrl}`] : []),
    "Se você não pediu isso, ignore este e-mail.",
  ].join("\n");

  const result = await sendMail({ to: input.to, subject, html, text });

  if (result.reason === "not_configured" && process.env.NODE_ENV !== "production") {
    console.warn(`[mail] Código de verificação para ${input.to}: ${input.code}`);
  }

  return result;
}

export async function sendFamilyInvite(input: {
  to: string;
  ownerName: string;
  code: string;
  appUrl: string;
}): Promise<SendResult> {
  const appUrl = appUrlFrom(input.appUrl);
  const inviteUrl = appUrl ? `${appUrl}/login?convite=${encodeURIComponent(input.code)}` : "";
  const subject = `${input.ownerName} convidou você para a família no Paivvi`;
  const safeOwner = escapeHtml(input.ownerName || "O dono da família");
  const safeEmail = escapeHtml(input.to);
  const safeCode = escapeHtml(input.code);
  const button = inviteUrl
    ? `<p style="margin:0 0 16px"><a href="${escapeHtml(inviteUrl)}" style="${BUTTON_STYLE}">Aceitar convite</a></p>`
    : "";

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f172a">
      <h2 style="margin:0 0 12px;font-size:20px;color:#15353d">Convite de família</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6">Olá!</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6"><strong>${safeOwner}</strong> convidou você para compartilhar os lançamentos do <strong>Paivvi</strong>.</p>
      <p style="margin:0 0 8px;font-size:14px;line-height:1.6">Para aceitar:</p>
      <ol style="margin:0 0 16px;padding-left:20px;font-size:14px;line-height:1.7;color:#334155">
        <li>Abra o link e entre (ou crie uma conta) com este e-mail: <strong>${safeEmail}</strong>.</li>
        <li>Vá em <strong>Ajustes → Família</strong>.</li>
        <li>Informe o código abaixo e toque em <strong>Aceitar</strong>.</li>
      </ol>
      <div style="margin:0 0 16px;padding:16px;border-radius:12px;background:#f2fbfb;border:1px solid #56c4c8;text-align:center">
        <span style="font-size:24px;font-weight:700;letter-spacing:6px;color:#2a5059">${safeCode}</span>
      </div>
      ${button}
      <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#475569">O convite é pessoal e só funciona com o e-mail acima.</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569">Se você não esperava este convite, ignore este e-mail.</p>
    </div>
  `.trim();

  const text = [
    "Olá!",
    "",
    `${input.ownerName || "O dono da família"} convidou você para compartilhar os lançamentos no Paivvi.`,
    "",
    "Para aceitar:",
    `1. Abra o app e entre (ou crie uma conta) com este e-mail: ${input.to}`,
    "2. Vá em Ajustes → Família.",
    "3. Informe o código abaixo e toque em Aceitar.",
    "",
    `Código do convite: ${input.code}`,
    ...(inviteUrl ? [`Link: ${inviteUrl}`] : appUrl ? [`Site: ${appUrl}`] : []),
    "",
    "O convite é pessoal e só funciona com o e-mail acima.",
    "Se você não esperava este convite, ignore este e-mail.",
  ].join("\n");

  const result = await sendMail({ to: input.to, subject, html, text });

  if (result.reason === "not_configured" && process.env.NODE_ENV !== "production") {
    console.warn(
      `[mail] Convite para ${input.to}: código ${input.code}${inviteUrl ? ` — ${inviteUrl}` : ""}`
    );
  }

  return result;
}
