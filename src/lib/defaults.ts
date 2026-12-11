import type { TxType } from "./types";

export const PALETTE = [
  "#34a853", // Verde-esmeralda
  "#4db6ac", // Verde-água
  "#1e88e5", // Azul-petróleo
  "#fbc02d", // Amarelo-ouro
  "#fb8c00", // Laranja-suave
  "#e53935", // Coral
  "#ec407a", // Rosa-antigo
  "#8e24aa", // Roxo-vinho
  "#8d6e63", // Marrom-terra
  "#9e9e9e", // Cinza-neutro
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
  { name: "Alimentação", type: "despesa", color: "#fb8c00" },
  { name: "Moradia", type: "despesa", color: "#1e88e5" },
  { name: "Saúde", type: "despesa", color: "#e53935" },
  { name: "Transporte", type: "despesa", color: "#8e24aa" },
  { name: "Educação", type: "despesa", color: "#fbc02d" },
  { name: "Lazer", type: "despesa", color: "#ec407a" },
  { name: "Assinaturas e Serviços", type: "despesa", color: "#4db6ac" },
  { name: "Vestuário", type: "despesa", color: "#8d6e63" },
  { name: "Dívidas", type: "despesa", color: "#e53935" },
  { name: "Outros", type: "despesa", color: "#9e9e9e" },
  { name: "Salário", type: "receita", color: "#34a853" },
  { name: "Renda Extra", type: "receita", color: "#4db6ac" },
  { name: "Rendimentos", type: "receita", color: "#34a853" },
  { name: "Investimentos", type: "receita", color: "#1e88e5" },
  { name: "Benefícios", type: "receita", color: "#8e24aa" },
  { name: "Outros", type: "receita", color: "#9e9e9e" },
];

export const DEFAULT_ACCOUNTS = [
  { name: "Carteira", kind: "cash" as const },
  { name: "Conta corrente", kind: "bank" as const },
  { name: "Cartão de crédito", kind: "card" as const },
  { name: "Vale alimentação", kind: "benefit" as const },
  { name: "Vale refeição", kind: "benefit" as const },
  { name: "Investimentos", kind: "investment" as const },
];

export const DEFAULT_METHODS = ["À vista"];

export const ACCOUNT_KIND_LABEL: Record<string, string> = {
  bank: "Banco",
  cash: "Dinheiro",
  benefit: "Benefício",
  investment: "Investimento",
  card: "Cartão",
};
