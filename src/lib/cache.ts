import { revalidateTag } from "next/cache";

/**
 * Tags do cache de dados do Next.js.
 *
 * O app é pequeno e familiar, então usamos tags globais: uma alteração em
 * qualquer usuário invalida o cache de todos. Isso é mais simples de manter e
 * evita dados antigos após edições compartilhadas.
 */
export const CACHE_TAGS = {
  transactions: "transactions",
  lookups: "lookups",
  accounts: "accounts",
  cards: "cards",
  recurring: "recurring",
  inbox: "inbox",
} as const;

export function revalidateData(...tags: string[]): void {
  for (const tag of tags) revalidateTag(tag);
}
