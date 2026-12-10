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
  /\b(receb\w*|recebiment\w*|sal[aá]rio|dep[oó]sito|estorno|reembolso|cashback|rendimento|creditad[oa]|entrada|venda|resgate|dividendo|juros\s+recebidos?)\b/i;
const EXPENSE =
  /\b(enviad\w*|pag\w*|compra|comprou|d[eé]bito|sa[ií]da|boleto|fatura|cobran[cç]a|pix\s+para|pix\b[^.]{0,40}\bpara\b|saque|tarifa|taxa|multa|juros|assinatura|mensalidade|recarga|parcela|financiamento|d[eé]bito\s+autom[aá]tico)\b/i;

const CONNECTIVE = /(?:de|do|da|dos|das|para|em|no|na|nos|nas|por|com|aos?|às?)/gi;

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

  const description = extractDescription(cleaned) || "Lançamento capturado";

  return {
    amount_cents: amount,
    type,
    date: todayISO(),
    description,
    raw_text: raw.slice(0, 2000),
  };
}
