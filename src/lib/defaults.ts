import type { TxType } from "./types";

export const PALETTE = [
  "#56c4c8",
  "#0ea5e9",
  "#8b5cf6",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
  "#2dd4bf",
  "#6366f1",
  "#f97316",
  "#84cc16",
  "#06b6d4",
  "#64748b",
];

export interface DefaultCategory {
  name: string;
  type: TxType;
  color: string;
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: "Alimentação", type: "despesa", color: "#f97316" },
  { name: "Moradia", type: "despesa", color: "#0ea5e9" },
  { name: "Transporte", type: "despesa", color: "#8b5cf6" },
  { name: "Saúde", type: "despesa", color: "#ef4444" },
  { name: "Educação", type: "despesa", color: "#eab308" },
  { name: "Lazer", type: "despesa", color: "#ec4899" },
  { name: "Pessoal", type: "despesa", color: "#2dd4bf" },
  { name: "Investimentos", type: "despesa", color: "#10b981" },
  { name: "Outros", type: "despesa", color: "#64748b" },
  { name: "Salário", type: "receita", color: "#56c4c8" },
  { name: "VA/VR", type: "receita", color: "#2dd4bf" },
  { name: "Freelance", type: "receita", color: "#0ea5e9" },
  { name: "Rendimentos", type: "receita", color: "#8b5cf6" },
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
