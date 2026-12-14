/**
 * Atualiza as listas locais usadas para validar e-mail (sem API paga).
 *
 * Rode de vez em quando com: node scripts/update-email-blocklists.mjs
 *
 * Fontes públicas (gratuitas):
 * - consolidated disposable domains (atualizada diariamente)
 * - disposable-email-domains (lista tradicional)
 * - npm disposable-email-domains (lista ampla)
 * - IANA TLD list (para rejeitar TLDs inexistentes, como .con)
 */
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const OUT_DIR = path.join(process.cwd(), "src", "data");

const SOURCES = [
  "https://raw.githubusercontent.com/shrinathsnayak/disposable-domains/main/domains.json",
  "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/refs/heads/main/disposable_email_blocklist.conf",
  "https://unpkg.com/disposable-email-domains@1.0.62/index.json",
];

function cleanDomain(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^\*\./, "");
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ao buscar ${url}`);
  return res.text();
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const domains = new Set();

  for (const url of SOURCES) {
    const text = await fetchText(url);
    let values;
    if (url.endsWith(".json")) {
      const json = JSON.parse(text);
      values = Array.isArray(json) ? json : json.domains || [];
    } else {
      values = text.split(/\r?\n/);
    }
    for (const value of values) {
      const domain = cleanDomain(value);
      if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) domains.add(domain);
    }
  }

  const tldText = await fetchText("https://data.iana.org/TLD/tlds-alpha-by-domain.txt");
  const tlds = tldText
    .split(/\r?\n/)
    .map((line) => line.trim().toUpperCase())
    .filter((line) => line && !line.startsWith("#"));

  await writeFile(
    path.join(OUT_DIR, "disposable-domains.json"),
    JSON.stringify([...domains].sort()),
    "utf8"
  );
  await writeFile(path.join(OUT_DIR, "tlds.json"), JSON.stringify(tlds.sort()), "utf8");

  console.log(`domínios temporários: ${domains.size}`);
  console.log(`TLDs válidos: ${tlds.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
