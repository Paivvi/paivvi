import type { TxType } from "./types";

export const PALETTE = [
  "#56c4c8",
  "#0ea5e9",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#a855f7",
  "#d946ef",
  "#ec4899",
  "#f43f5e",
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#eab308",
  "#84cc16",
  "#22c55e",
  "#10b981",
  "#14b8a6",
  "#06b6d4",
  "#0d9488",
  "#0284c7",
  "#4f46e5",
  "#7c3aed",
  "#c026d3",
  "#db2777",
  "#dc2626",
  "#ea580c",
  "#ca8a04",
  "#65a30d",
  "#059669",
  "#0f766e",
  "#475569",
  "#64748b",
  "#78716c",
  "#9f1239",
  "#1e40af",
  "#5b21b6",
];

export function normalizeHexColor(value: unknown, fallback: string): string {
  const text = String(value ?? "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : fallback;
}

export interface DefaultCategory {
  name: string;
  type: TxType;
  color: string;
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: "Alimentação", type: "despesa", color: "#f97316" },
  { name: "Moradia", type: "despesa", color: "#0ea5e9" },
  { name: "Saúde", type: "despesa", color: "#ef4444" },
  { name: "Transporte", type: "despesa", color: "#8b5cf6" },
  { name: "Educação", type: "despesa", color: "#eab308" },
  { name: "Lazer", type: "despesa", color: "#ec4899" },
  { name: "Assinaturas e Serviços", type: "despesa", color: "#06b6d4" },
  { name: "Vestuário", type: "despesa", color: "#a855f7" },
  { name: "Dívidas", type: "despesa", color: "#dc2626" },
  { name: "Outros", type: "despesa", color: "#64748b" },
  { name: "Salário", type: "receita", color: "#10b981" },
  { name: "Renda Extra", type: "receita", color: "#0ea5e9" },
  { name: "Rendimentos", type: "receita", color: "#14b8a6" },
  { name: "Investimentos", type: "receita", color: "#6366f1" },
  { name: "Benefícios", type: "receita", color: "#22c55e" },
  { name: "Outros", type: "receita", color: "#64748b" },
];

export const DEFAULT_ACCOUNTS = [
  { name: "Carteira", kind: "cash" as const },
  { name: "Conta corrente", kind: "bank" as const },
  { name: "Cartão de crédito", kind: "card" as const },
  { name: "Vale alimentação", kind: "benefit" as const },
  { name: "Vale refeição", kind: "benefit" as const },
  { name: "Investimentos", kind: "investment" as const },
];

export const DEFAULT_METHODS = ["Pix", "Débito", "Crédito", "Dinheiro", "Transferência"];

export const ACCOUNT_KIND_LABEL: Record<string, string> = {
  bank: "Banco",
  cash: "Dinheiro",
  benefit: "Benefício",
  investment: "Investimento",
  card: "Cartão",
};
