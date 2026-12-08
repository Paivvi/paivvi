type SendResult = { sent: boolean; reason?: string };

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendPasswordResetCode(input: {
  to: string;
  name: string;
  code: string;
}): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim() || "Finanças <onboarding@resend.dev>";
  const subject = "Seu código de recuperação — Finanças";
  const safeName = escapeHtml(input.name || "Olá");
  const safeCode = escapeHtml(input.code);

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f172a">
      <h2 style="margin:0 0 12px;font-size:20px;color:#15353d">Recuperação de senha</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6">Olá, ${safeName}.</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6">Use este código para criar uma nova senha no app <strong>Finanças</strong>:</p>
      <div style="margin:0 0 16px;padding:16px;border-radius:12px;background:#f2fbfb;border:1px solid #c3ecee;text-align:center">
        <span style="font-size:32px;font-weight:700;letter-spacing:8px;color:#2a5059">${safeCode}</span>
      </div>
      <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#475569">O código vale por <strong>15 minutos</strong> e só pode ser usado uma vez.</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569">Se você não pediu isso, ignore este e-mail. Sua senha atual continua a mesma.</p>
    </div>
  `.trim();

  const text = [
    `Olá, ${input.name || ""}.`,
    "",
    "Seu código de recuperação do app Finanças é:",
    input.code,
    "",
    "O código vale por 15 minutos e só pode ser usado uma vez.",
    "Se você não pediu isso, ignore este e-mail.",
  ].join("\n");

  if (!apiKey) {
    console.warn(
      `[mail] RESEND_API_KEY não configurada. Código de recuperação para ${input.to}: ${input.code}`
    );
    return { sent: false, reason: "not_configured" };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject,
      html,
      text,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("[mail] Falha ao enviar e-mail:", res.status, detail.slice(0, 500));
    return { sent: false, reason: "send_failed" };
  }

  return { sent: true };
}
