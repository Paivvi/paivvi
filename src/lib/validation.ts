const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value);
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
