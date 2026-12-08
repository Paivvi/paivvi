export function parseMoneyToCents(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return Math.round(value * 100);
  }

  let s = String(value).trim();
  if (!s) return null;

  const negative = s.includes("-");
  s = s
    .replace(/[Rr]\$\s?/g, "")
    .replace(/\s/g, "")
    .replace(/[^\d.,-]/g, "");

  if (!s) return null;

  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  if (hasComma && hasDot) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    s = s.replace(",", ".");
  } else if (hasDot) {
    const parts = s.split(".");
    const last = parts[parts.length - 1];
    if (parts.length > 2 || (parts.length === 2 && last.length === 3 && parts[0].length > 0 && s.length > 4)) {
      s = s.replace(/\./g, "");
    }
  }

  const num = Number(s);
  if (!Number.isFinite(num)) return null;
  return Math.round((negative ? -Math.abs(num) : num) * 100);
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatBRL(cents: number): string {
  return brl.format((cents || 0) / 100);
}

export function formatCompactBRL(cents: number): string {
  const value = (cents || 0) / 100;
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `R$ ${(value / 1_000_000).toFixed(1).replace(".", ",")} mi`;
  if (abs >= 1_000) return `R$ ${(value / 1_000).toFixed(1).replace(".", ",")} mil`;
  return formatBRL(cents);
}

export function centsToInput(cents: number): string {
  return ((cents || 0) / 100).toFixed(2).replace(".", ",");
}

export function centsToNumber(cents: number): number {
  return Math.round((cents || 0)) / 100;
}
