import disposableDomains from "@/data/disposable-domains.json";
import { emailFormatProblem, normalizeEmail } from "@/lib/validation";

const BLOCKED_DOMAINS = new Set(disposableDomains as string[]);

/**
 * Validação completa usada no servidor: forma, TLD real e domínios temporários.
 * A lista é local e pode ser atualizada com `npm run email:update-lists`.
 */
export function emailDomainProblem(value: unknown): string | null {
  const formatProblem = emailFormatProblem(value);
  if (formatProblem) return formatProblem;

  const domain = normalizeEmail(value).split("@")[1];
  const labels = domain.split(".");
  for (let index = 0; index < labels.length - 1; index += 1) {
    const candidate = labels.slice(index).join(".");
    if (BLOCKED_DOMAINS.has(candidate)) {
      return "E-mails temporários não são permitidos.";
    }
  }
  return null;
}
