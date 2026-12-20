export type TxType = "receita" | "despesa";
export type TxStatus = "confirmado" | "previsto";
export type AccountKind = "bank" | "cash" | "benefit" | "investment" | "card";

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  email_verified_at: string | null;
  capture_token: string;
  household_id: string | null;
  avatar_url: string | null;
  mobile_nav: string | null;
  created_at: string;
}

export interface SessionUser extends User {
  /** ID real do usuário autenticado (para perfil/senha). */
  authId: string;
  /** ID usado para dados financeiros (dono da família/compartilhamento). */
  dataUserId: string;
  isOwner: boolean;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: TxType;
  color: string | null;
  icon: string | null;
  sort_order: number;
  archived: number;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  kind: AccountKind;
  initial_balance_cents: number;
  is_food_benefit: number;
  include_in_total: number;
  sort_order: number;
  archived: number;
}

export interface PaymentMethod {
  id: string;
  user_id: string;
  name: string;
  is_credit_card: number;
  closing_day: number | null;
  due_day: number | null;
  sort_order: number;
  archived: number;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TxType;
  date: string;
  amount_cents: number;
  description: string;
  category_id: string | null;
  account_id: string | null;
  method_id: string | null;
  status: TxStatus;
  source: string;
  external_id: string | null;
  invoice_month: string | null;
  due_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface TransactionRow {
  id: string;
  type: TxType;
  date: string;
  /** Data usada nas listas/fluxo (para cartões, o vencimento da fatura). */
  display_date?: string;
  amount_cents: number;
  description: string;
  category_id: string | null;
  account_id: string | null;
  method_id: string | null;
  status: TxStatus;
  invoice_month: string | null;
  due_date: string | null;
  notes: string | null;
  category_name: string | null;
  category_color: string | null;
  account_name: string | null;
  method_name: string | null;
}

export interface TransactionView extends TransactionRow {
  user_id: string;
  source: string;
  external_id: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Compact wire format for the transactions page. Keeps the RSC payload small
 * when sending thousands of rows to the client.
 * [id, type, date, amount_cents, description, categoryIndex, accountIndex,
 *  methodIndex, status, notes, displayDate]
 */
export type CompactTransaction = [
  string,
  0 | 1,
  string,
  number,
  string,
  number,
  number,
  number,
  0 | 1,
  string | null,
  string,
];

export interface InboxItem {
  id: string;
  user_id: string;
  raw_text: string;
  parsed_amount_cents: number | null;
  parsed_type: TxType | null;
  parsed_date: string | null;
  status: "pendente" | "aceito" | "descartado";
  created_at: string;
}

export interface RecurringRule {
  id: string;
  user_id: string;
  type: TxType;
  amount_cents: number;
  description: string;
  category_id: string | null;
  account_id: string | null;
  method_id: string | null;
  frequency: string;
  next_date: string | null;
  active: number;
  external_id: string | null;
}

export interface MonthTotals {
  month: string;
  label: string;
  receitas: number;
  despesas: number;
  saldo: number;
  /** Saldo geral acumulado (saldo inicial + confirmados + projeção) até o fim do mês. */
  saldoAcumulado?: number;
}

export interface CardSummary {
  method: PaymentMethod;
  total: number;
  confirmed: number;
  previsto: number;
  count: number;
  paidAt: string | null;
}

export interface CardOverview {
  month: string;
  cards: CardSummary[];
  transactions: TransactionView[];
  total: number;
  previsto: number;
}

export interface DueToday {
  count: number;
  total: number;
}

export interface FamilyOverview {
  owner: { id: string; name: string; email: string; avatar_url: string | null };
  members: Array<{ id: string; name: string; email: string; avatar_url: string | null }>;
  invites: Array<{ id: string; email: string; token: string | null; created_at: string }>;
  isOwner: boolean;
}

export interface DashboardData {
  period: { from: string; to: string; label: string; key: string };
  totals: {
    receitas: number;
    despesas: number;
    resultado: number;
  };
  forecast: MonthTotals[];
  balances: Array<{ account: Account; balance: number }>;
  totalBalance: number;
  monthly: MonthTotals[];
  byCategory: Array<{ id: string; name: string; color: string; total: number }>;
  byMethod: Array<{ name: string; total: number }>;
  upcoming: TransactionView[];
  recent: TransactionView[];
  pendingInbox: number;
  months: string[];
}
