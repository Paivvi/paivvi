import validTlds from "@/data/tlds.json";

const TLDS = new Set(validTlds as string[]);

const LOCAL_RE =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const DOMAIN_LABEL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

export function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

/** Valida forma e TLD (evita erro comum de domínio como `.con`). */
export function emailFormatProblem(value: unknown): string | null {
  const email = normalizeEmail(value);
  if (!email || email.length > 254) return "E-mail inválido.";

  const at = email.lastIndexOf("@");
  if (at <= 0 || at !== email.indexOf("@")) return "E-mail inválido.";

  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || !LOCAL_RE.test(local)) return "E-mail inválido.";

  const labels = domain.split(".");
  if (labels.length < 2 || labels.some((label) => !DOMAIN_LABEL_RE.test(label))) {
    return "E-mail inválido.";
  }

  const tld = labels[labels.length - 1].toUpperCase();
  if (!TLDS.has(tld)) return "Domínio de e-mail inválido.";

  return null;
}

export function isValidEmail(value: string): boolean {
  return emailFormatProblem(value) === null;
}

export function nameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) return "Informe seu nome (pelo menos 2 caracteres).";
  if (trimmed.length > 80) return "O nome pode ter no máximo 80 caracteres.";
  return null;
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "A senha precisa ter ao menos 8 caracteres.";
  if (!/\p{L}/u.test(password)) return "A senha precisa ter pelo menos uma letra.";
  if (!/\d/.test(password)) return "A senha precisa ter pelo menos um número.";
  return null;
}

export function normalizeResetCode(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "").slice(0, 6);
}

export function isValidResetCode(value: string): boolean {
  return /^\d{6}$/.test(normalizeResetCode(value));
}
