import { parseMoneyToCents } from "./money";
import { todayISO } from "./dates";
import type { TxType } from "./types";

export interface ParsedCapture {
  amount_cents: number | null;
  type: TxType | null;
  date: string;
  description: string;
  raw_text: string;
}

const INCOME =
  /\b(receb\w*|recebiment\w*|sal[aá]rio|dep[oó]sito|estorno|reembolso|cashback|rendimento|creditad[oa]|entrada|venda|resgate|dividendo|juros\s+recebidos?|transferiu\b[^.]{0,80}\bpara\s+sua\s+conta)\b/i;
const EXPENSE =
  /\b(enviad\w*|pag\w*|compra|comprou|d[eé]bito|sa[ií]da|boleto|fatura|cobran[cç]a|pix\s+para|pix\b[^.]{0,40}\bpara\b|saque|tarifa|taxa|multa|juros|assinatura|mensalidade|recarga|parcela|financiamento|d[eé]bito\s+autom[aá]tico)\b/i;

const CONNECTIVE = /(?:de|do|da|dos|das|para|em|no|na|nos|nas|por|com|aos?|às?)/gi;

function removeNoise(text: string): string {
  return text
    .replace(/\b(?:cpf|cnpj)\b[^,]*/gi, " ")
    .replace(/\b(?:cart[aã]o(?:\s+final|\s+terminado\s+em)?\s*\*?\d{4})\b/gi, " ")
    .replace(/\b(?:no|na)\s+(?:cr[eé]dito|d[eé]bito)\b/gi, " ")
    .replace(/\b(?:no\s+valor\s+de|valor\s+de)\b/gi, " ")
    .replace(/R\$\s*[\d.,]+/gi, " ")
    .replace(/\b\d{1,3}(?:\.\d{3})*,\d{2}\b/g, " ")
    .replace(/\b\d+[.,]\d{2}\b/g, " ")
    .replace(/\b\d{2}\/\d{2}(?:\/\d{2,4})?\b/g, " ")
    .replace(/\b(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/g, " ")
    .replace(/\b(?:foi\s+)?(?:aprovad[ao]|realizad[ao]|efetuad[ao])\b/gi, " ")
    .replace(/\b(?:dia|às)\b/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/\b(para|de)\s+(?:para|de)\s+/gi, "$1 ")
    .replace(/\s*,\s*(?=,)/g, "")
    .replace(/\s*,\s*\./g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function cleanupName(value: string): string {
  let text = value
    .replace(/\s*,?\s*(?:foi\s+)?aprovad[ao].*$/i, "")
    .replace(/\s*,?\s*no\s+valor.*$/i, "")
    .replace(/\s*,?\s*dia\s+\d{2}\/\d{2}.*$/i, "")
    .replace(/\s*,?\s*às\s+\d{1,2}:\d{2}.*$/i, "")
    .replace(/^[\s,;:.\-–—]+|[\s,;:.\-–—]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  text = text.replace(/^(?:de|da|do|dos|das|para|em|no|na)\s+/i, "");
  text = text.replace(/\s+(?:de|da|do|dos|das|para|em|no|na|com|via)$/i, "");

  if (text && text === text.toUpperCase() && /[A-ZÀ-Ý]{3}/.test(text)) {
    text = text
      .toLocaleLowerCase("pt-BR")
      .replace(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) => space + letter.toUpperCase())
      .replace(/\b(De|Da|Do|Dos|Das|E)\b/g, (word) => word.toLowerCase());
  }

  return text.slice(0, 80).trim();
}

function isPlausibleName(value: string): boolean {
  const text = value.trim();
  if (text.length < 2 || text.length > 80) return false;
  if (!/[\p{L}]/u.test(text)) return false;
  if (/\b(?:aprovad|realizad|efetuad|enviad|recebid|cart[aã]o|fatura|valor|conta|pix|transfer[eê]ncia|ted|doc|compra|pagamento|boleto)\b/i.test(text)) {
    return false;
  }
  return true;
}

function extractCounterparty(cleaned: string): string | null {
  const plain = removeNoise(cleaned);
  const candidates: string[] = [];

  // "PABLO SILVA transferiu R$ 41,77 para sua conta"
  const beforeVerb = plain.match(
    /\b([A-ZÀ-Ý][\p{L}.'-]+(?:\s+(?:de|da|do|dos|das|e|[A-ZÀ-Ý][\p{L}.'-]+)){1,6})\s+(?:transferiu|enviou|pagou|recebeu|fez\s+um\s+pix)\b/u
  );
  if (beforeVerb?.[1]) candidates.push(beforeVerb[1]);

  // "Pix ... para PABLO SILVA DE PAIVA" / "Pix ... de Maria"
  const pix = plain.match(
    /\bpix\b[\s\S]{0,120}?\b(?:para|de)\s+([A-Za-zÀ-Ý0-9][\p{L}0-9.'-]*(?:\s+(?:de|da|do|dos|das|e|[A-Za-zÀ-Ý0-9][\p{L}0-9.'-]*)){0,6})(?=\s*(?:[,.;]|$|\bem\b|\bàs\b|\bno\b|\bna\b|\bvia\b|\bpelo\b|\bpela\b|\bcom\b|\bpara\b|\bde\b))/iu
  );
  if (pix?.[1]) candidates.push(pix[1]);

  // "Compra ... em ASAAS *PONTO FIBRA ..." (a vírgula fecha o nome do
  // estabelecimento na maioria das notificações de cartão).
  if (/\b(?:compra|comprou|pagamento|pago)\b/i.test(cleaned)) {
    const purchaseIndex = cleaned.search(/\b(?:compra|comprou|pagamento|pago)\b/i);
    const purchaseText = cleaned.slice(Math.max(0, purchaseIndex));
    const em = purchaseText.match(
      /\bem\s+([^,.;]+?)(?=\s*(?:,|\.|$|\b(?:dia|às|foi|aprovad|no\s+valor|valor)\b))/i
    );
    if (em?.[1]) candidates.push(em[1]);

    const direct = purchaseText.match(
      /\b(?:compra|comprou|pagamento)\s+(?:na|no|nos|nas)\s+(?!(?:cr[eé]dito|d[eé]bito|cart[aã]o)\b)([^,.;]+?)(?=\s*(?:,|\.|$|R\$|\b\d{1,3}(?:\.\d{3})*,\d{2}\b|\b\d+[.,]\d{2}\b|\b(?:dia|às|aprovad|foi|no\s+valor)\b))/i
    );
    if (direct?.[1]) candidates.push(direct[1]);
  }

  for (const candidate of candidates) {
    const name = cleanupName(candidate);
    if (isPlausibleName(name)) return name;
  }

  if (/\bboleto\b/i.test(cleaned)) return "Boleto";
  return null;
}

function extractDate(text: string): string | null {
  // Prioriza data explicitamente rotulada (notificação do iOS/Atalhos).
  const labeled =
    text.match(
      /\b(?:data|date)\b\s*[:\-]\s*(\d{4})-(\d{2})-(\d{2})(?:[T\s](?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?/i
    ) ||
    text.match(
      /\b(?:data|date)\b\s*[:\-]\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:[,\s]+(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?/i
    );

  const isoMatch = (labeled?.[0] ?? text).match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  let day: number;
  let month: number;
  let year: number;
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    const m =
      labeled?.[0].match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/) ||
      text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (!m) return null;
    day = Number(m[1]);
    month = Number(m[2]);
    if (m[3]) {
      year = Number(m[3]);
      if (year < 100) year += 2000;
    } else {
      year = new Date().getFullYear();
    }
  }

  if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) return null;
  if (day < 1 || day > 31 || month < 1 || month > 12 || year < 2000 || year > 2100) return null;
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return null;
  // Rejeita datas impossíveis (ex.: 31/02 vira mês seguinte no JS).
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() + 1 !== month || dt.getUTCDate() !== day) {
    return null;
  }
  return iso;
}

function extractDescription(cleaned: string): string {
  let text = cleaned;

  // Remove money amounts together with the connective word glued to them,
  // so "Pix enviado de R$ 45,90 para X" does not leave a dangling "de para".
  text = text.replace(/\b(?:no\s+valor\s+de|valor\s+de|de|por)\s*R\$\s*[\d.,]+/gi, " ");
  text = text.replace(/R\$\s*[\d.,]+/gi, " ");
  text = text.replace(/\b\d{1,3}(?:\.\d{3})*,\d{2}\b/g, " ");
  text = text.replace(/\b\d+[.,]\d{2}\b/g, " ");

  // Dates and times.
  text = text.replace(/\b\d{2}\/\d{2}(?:\/\d{2,4})?\b/g, " ");
  text = text.replace(/\b(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/g, " ");

  // Card / bank identifiers and common fillers.
  text = text.replace(/\b(?:cart[aã]o(?:\s+final|\s+terminado\s+em)?\s*\*?\d{4})\b/gi, " ");
  text = text.replace(/\b(?:via|por)\s+(?:pix|ted|doc|cart[aã]o)\b/gi, " ");
  text = text.replace(/\b(?:no|na)\s+(?:cr[eé]dito|d[eé]bito)\b/gi, " ");
  text = text.replace(/\b(?:hoje|ontem|agora)\b/gi, " ");
  text = text.replace(/\b(?:seu|sua)\s+(?:pix|transfer[eê]ncia|compra|pagamento)\b/gi, " ");

  // Notification intro / bank boilerplate.
  text = text.replace(/^\s*(?:nova\s+mensagem|notifica[cç][aã]o|aviso|alerta)\s*[:\-–—]\s*/i, " ");
  text = text.replace(
    /^\s*(?:voc[eê]\s+)?(?:fez|realizou|enviou|recebeu|pagou|comprou|transferiu)\s+(?:um\s+|uma\s+)?(?:pix|transfer[eê]ncia|ted|doc|pagamento|compra)?\s*/i,
    " "
  );
  text = text.replace(
    /^\s*(?:pix|transfer[eê]ncia|ted|doc|compra|pagamento|boleto|d[eé]bito|cr[eé]dito)\s+(?:enviad[oa]|recebid[oa]|aprovad[oa]|realizad[oa]|efetuad[oa]|no\s+d[eé]bito|no\s+cr[eé]dito)\s*/i,
    " "
  );
  text = text.replace(/\b(?:aprovad[oa]|realizad[oa]|efetuad[oa]|conclu[ií]d[oa]|com\s+sucesso|creditad[oa]|debitad[oa]|cobrad[oa])\b/gi, " ");
  text = text.replace(
    /^\s*(?:estorno|reembolso|cashback)\s+(?:recebid[oa]|de|do|da|dos|das)\s*/i,
    " "
  );

  // A leading "Compra na Padaria" / "Pix para João" — keep the counterpart.
  text = text.replace(
    /^\s*(?:compra|pagamento|pix|transfer[eê]ncia|ted|doc)\s+(?:na|no|nos|nas|em|de|para|aos?|às?)\s+/i,
    " "
  );

  // Collapse repeated or dangling connectives left after the clean-up.
  let previous = "";
  while (previous !== text) {
    previous = text;
    text = text.replace(
      new RegExp(`\\b${CONNECTIVE.source}\\s+(?=${CONNECTIVE.source}\\b)`, "gi"),
      " "
    );
  }
  text = text.replace(new RegExp(`^\\s*${CONNECTIVE.source}\\s+`, "i"), " ");
  text = text.replace(new RegExp(`\\s+${CONNECTIVE.source}\\s*$`, "i"), " ");

  // Punctuation and whitespace.
  text = text.replace(/\s*[·•|]\s*/g, " ");
  text = text.replace(/^[\s,;:.\-–—]+|[\s,;:.\-–—]+$/g, " ");
  text = text.replace(/\s{2,}/g, " ").trim();

  if (text) text = text.charAt(0).toUpperCase() + text.slice(1);

  return text.slice(0, 160);
}

export function parseCapture(text: string): ParsedCapture {
  const raw = String(text ?? "").trim();
  const cleaned = raw.replace(/\s+/g, " ");

  let amount: number | null = null;
  const money = /R\$\s*([\d.]+(?:,\d{2})?)/i.exec(cleaned);
  if (money) {
    amount = parseMoneyToCents(money[1]);
  } else {
    const loose = /(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2})/.exec(cleaned);
    if (loose) amount = parseMoneyToCents(loose[1]);
  }

  let type: TxType | null = null;
  if (INCOME.test(cleaned)) type = "receita";
  else if (EXPENSE.test(cleaned)) type = "despesa";

  const counterparty = extractCounterparty(cleaned);
  const description = counterparty || extractDescription(cleaned) || "Lançamento capturado";

  return {
    amount_cents: amount,
    type,
    date: extractDate(cleaned) ?? todayISO(),
    description,
    raw_text: raw.slice(0, 2000),
  };
}
