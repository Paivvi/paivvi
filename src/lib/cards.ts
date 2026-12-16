import { addMonths, monthEnd, monthOf } from "./dates";
import type { PaymentMethod } from "./types";

export interface CardInvoice {
  invoiceMonth: string;
  dueDate: string | null;
}

function clampDay(day: number, month: string): number {
  const last = Number(monthEnd(month).slice(8, 10));
  return Math.min(Math.max(1, Math.trunc(day)), last);
}

function dateInMonth(month: string, day: number): string {
  return `${month}-${String(clampDay(day, month)).padStart(2, "0")}`;
}

function validDay(day: number | null | undefined): number | null {
  return day && day >= 1 && day <= 31 ? day : null;
}

/**
 * Mês da fatura (fechamento) correspondente ao mês de vencimento exibido.
 * Ex.: cartão fecha dia 25 e vence dia 1 — a fatura que vence em dezembro
 * fechou em novembro. Sem vencimento configurado, o mês exibido é o próprio
 * mês da fatura.
 */
export function cardInvoiceMonthForDueMonth(
  month: string,
  method: Pick<PaymentMethod, "closing_day" | "due_day"> | null | undefined
): string {
  const closingDay = validDay(method?.closing_day);
  const dueDay = validDay(method?.due_day);
  if (!dueDay) return month;
  return closingDay && dueDay < closingDay ? addMonths(month, -1) : month;
}

/**
 * Regra padrão de cartão:
 * - compra até o dia de fechamento entra na fatura do mês da compra;
 * - depois do fechamento entra na fatura do mês seguinte;
 * - o vencimento cai no mês da fatura, ou no mês seguinte quando o
 *   vencimento é antes do fechamento (ex.: fecha 25, vence 5).
 */
export function cardInvoiceFor(
  date: string,
  method: Pick<PaymentMethod, "closing_day" | "due_day"> | null | undefined
): CardInvoice {
  const month = monthOf(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !month) {
    return { invoiceMonth: month, dueDate: null };
  }

  const purchaseDay = Number(date.slice(8, 10));
  const closingDay =
    method?.closing_day && method.closing_day >= 1 && method.closing_day <= 31
      ? method.closing_day
      : null;
  const dueDay =
    method?.due_day && method.due_day >= 1 && method.due_day <= 31 ? method.due_day : null;

  let invoiceMonth = month;
  if (closingDay && purchaseDay > closingDay) {
    invoiceMonth = addMonths(month, 1);
  }

  if (!dueDay) return { invoiceMonth, dueDate: null };

  const dueMonth =
    closingDay && dueDay < closingDay ? addMonths(invoiceMonth, 1) : invoiceMonth;
  return { invoiceMonth, dueDate: dateInMonth(dueMonth, dueDay) };
}

/**
 * Data da compra que faz uma recorrência cair na fatura/vencimento desejados.
 * `month` é o mês de vencimento exibido no app (não o mês da compra).
 */
export function recurringPurchaseDateForDueMonth(
  day: number,
  month: string,
  method: Pick<PaymentMethod, "closing_day" | "due_day"> | null | undefined
): string {
  const targetInvoice = cardInvoiceMonthForDueMonth(month, method);
  const closingDay = validDay(method?.closing_day);
  const safeDay = Math.min(Math.max(1, Math.trunc(day) || 1), 31);

  if (!closingDay) return dateInMonth(targetInvoice, safeDay);

  const candidates =
    safeDay > closingDay
      ? [addMonths(targetInvoice, -1), targetInvoice]
      : [targetInvoice, addMonths(targetInvoice, -1)];
  for (const candidate of candidates) {
    const date = dateInMonth(candidate, safeDay);
    if (cardInvoiceFor(date, method).invoiceMonth === targetInvoice) return date;
  }

  // Ex.: dia 31 com fechamento 28 em fevereiro. Não existe compra nesse mês
  // que feche na fatura desejada, então usamos o próprio dia do fechamento.
  return dateInMonth(targetInvoice, closingDay);
}

export function cardInvoiceLabel(month: string): string {
  const names = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return month;
  return `${names[monthNumber - 1]} de ${year}`;
}
