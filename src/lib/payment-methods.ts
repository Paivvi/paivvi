import type { PaymentMethod } from "./types";

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function isCashMethod(method: Pick<PaymentMethod, "name">): boolean {
  const name = normalizeName(method.name);
  return name === "a vista" || name === "avista";
}

export function expenseMethods(
  methods: PaymentMethod[],
  currentId?: string | null
): PaymentMethod[] {
  const cash = methods.find(
    (method) => isCashMethod(method) && method.is_credit_card !== 1 && method.archived !== 1
  );
  const cards = methods.filter(
    (method) =>
      method.is_credit_card === 1 && !isCashMethod(method) && method.archived !== 1
  );

  const result: PaymentMethod[] = [];
  if (cash) result.push(cash);
  for (const card of cards) {
    if (!result.some((item) => item.id === card.id)) result.push(card);
  }

  if (currentId) {
    const current = methods.find((method) => method.id === currentId);
    if (current && !result.some((item) => item.id === current.id)) result.push(current);
  }

  return result;
}

export function defaultExpenseMethodId(methods: PaymentMethod[]): string {
  const cash = methods.find(
    (method) => isCashMethod(method) && method.is_credit_card !== 1 && method.archived !== 1
  );
  return cash?.id ?? "";
}
