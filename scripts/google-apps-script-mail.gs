/**
 * Paivvi — envio de e-mail pelo Gmail via Google Apps Script
 * ==========================================================
 *
 * Como usar (uma vez só):
 *
 * 1. Abra https://script.google.com e clique em "Novo projeto".
 * 2. Apague o conteúdo de `Code.gs` e cole este arquivo inteiro.
 * 3. Troque o valor de SECRET por um segredo longo e aleatório.
 *    Use exatamente o mesmo valor em MAIL_WEBHOOK_SECRET na Vercel.
 * 4. Rode a função `testarEnvio` (menu Executar) para autorizar o Gmail.
 * 5. Implante: "Implantar" → "Nova implantação" → tipo "App da Web".
 *    - Executar como: "Eu" (sua conta)
 *    - Quem tem acesso: "Qualquer pessoa"
 *    Copie a URL terminada em `/exec`.
 * 6. Na Vercel, configure:
 *    - MAIL_WEBHOOK_URL    = a URL copiada
 *    - MAIL_WEBHOOK_SECRET = o mesmo SECRET abaixo
 *    - MAIL_FROM_NAME      = Paivvi (opcional)
 *    - APP_URL             = https://paivvi.vercel.app
 *    Depois faça um novo deploy.
 *
 * Observações:
 * - O remetente é sempre o Gmail da conta que implantou o script.
 * - Conta Gmail comum: até 100 destinatários por dia (cota do Google).
 * - "Qualquer pessoa" é necessário para o servidor chamar o script; o segredo
 *   impede que outra pessoa use a URL para enviar spam.
 * - Se alterar este código depois, crie uma NOVA implantação (ou edite a atual)
 *   e atualize a URL na Vercel se ela mudar.
 *
 * Se ao clicar em "Revisar permissões" aparecer o erro do Google Drive
 * ("Não foi possível abrir o arquivo"):
 * - use uma janela anônima e entre SOMENTE com a conta dona do script;
 * - ou saia de todas as contas Google no navegador e entre só com ela;
 * - salve/nomeie o projeto antes de rodar `testarEnvio`;
 * - opcional: ative `appsscript.json` e cole o conteúdo de `scripts/appsscript.json`
 *   para limitar as permissões (sem acesso ao Drive).
 */

const SECRET = "TROQUE_POR_UM_SEGREDO_LONGO_E_ALEATORIO";
const FROM_NAME = "Paivvi";

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || "{}";
    const body = JSON.parse(raw);

    if (!body || !body.secret || body.secret !== SECRET) {
      return json({ ok: false, error: "unauthorized" });
    }

    const to = String(body.to || "").trim();
    const subject = String(body.subject || "").replace(/[\r\n]+/g, " ").trim();
    const text = String(body.text || "");
    const html = String(body.html || "");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject) {
      return json({ ok: false, error: "invalid_payload" });
    }

    const options = {
      htmlBody: html,
      name: String(body.name || FROM_NAME),
    };
    if (body.replyTo) options.replyTo = String(body.replyTo);

    MailApp.sendEmail(to, subject, text, options);

    return json({
      ok: true,
      remaining: MailApp.getRemainingDailyQuota(),
    });
  } catch (error) {
    return json({
      ok: false,
      error: String(error && error.message ? error.message : error),
    });
  }
}

function doGet() {
  return json({
    ok: true,
    service: "paivvi-mail",
    remaining: MailApp.getRemainingDailyQuota(),
  });
}

/** Rode esta função no editor para autorizar e testar o envio. */
function testarEnvio() {
  MailApp.sendEmail(
    Session.getActiveUser().getEmail(),
    "Teste Paivvi",
    "Se você recebeu este e-mail, o Apps Script está funcionando."
  );
}

function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON
  );
}
