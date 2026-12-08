import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA_SQL } from "../src/lib/schema.ts";
import { hashPassword, newToken } from "../src/lib/password.ts";
import { parseMoneyToCents } from "../src/lib/money.ts";

const SPREADSHEET_ID =
  process.env.SHEET_ID || "1y9HQvs5ktIzxoDN6obiAZCHvePEwkYCgZPk7RVhShU0";
const EMAIL = (process.env.IMPORT_EMAIL || "").trim().toLowerCase();
const PASSWORD = process.env.IMPORT_PASSWORD || "";
const USE_LOCAL = process.argv.includes("--local");

if (!EMAIL || !PASSWORD) {
  console.error("Defina IMPORT_EMAIL e IMPORT_PASSWORD da conta de destino antes de rodar.");
  process.exit(1);
}

const SHEETS = {
  lancamentos: "Lançamentos",
  categorias: "Categoria",
  pagamentos: "Formas de Pagamento",
  padroes: "Padrões",
};

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") {
      field += c;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows
    .map((r) => r.map((v) => String(v ?? "").trim()))
    .filter((r) => r.some((v) => v !== ""));
}

async function loadSheet(key, name) {
  const backupDir = path.join(process.cwd(), "data", "sheets-backup");
  const file = path.join(backupDir, `${key}.csv`);

  if (USE_LOCAL) {
    if (!fs.existsSync(file)) throw new Error(`Backup local não encontrado: ${file}`);
    return parseCSV(fs.readFileSync(file, "utf8"));
  }

  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(name)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao baixar "${name}" (HTTP ${res.status})`);
  const text = await res.text();
  fs.mkdirSync(backupDir, { recursive: true });
  fs.writeFileSync(file, text, "utf8");
  return parseCSV(text);
}

function toISO(value) {
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(value || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function toISOWithTime(value) {
  const m = /(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(value || "");
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}T${m[4] ?? "00"}:${m[5] ?? "00"}:${m[6] ?? "00"}`;
}

async function main() {
  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, "finance.db"));
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA_SQL);

  let user = db.prepare("SELECT * FROM users WHERE email = ?").get(EMAIL);
  if (!user) {
    const id = crypto.randomUUID();
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash, capture_token) VALUES (?, ?, ?, ?, ?)"
    ).run(id, "Demo", EMAIL, hashPassword(PASSWORD), newToken(16));
    user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    console.log(`Usuário criado: ${EMAIL} / ${PASSWORD}`);
  } else {
    console.log(`Usando usuário existente: ${EMAIL}`);
  }

  const [lancRaw, catRaw, pagRaw, recRaw] = await Promise.all([
    loadSheet("lancamentos", SHEETS.lancamentos),
    loadSheet("categorias", SHEETS.categorias),
    loadSheet("pagamentos", SHEETS.pagamentos),
    loadSheet("padroes", SHEETS.padroes),
  ]);

  const cats = catRaw.slice(1);
  const pags = pagRaw.slice(1);
  const lanc = lancRaw.slice(1);
  const recs = recRaw.slice(1);

  const catMap = new Map();
  const upsertCategory = db.prepare(
    "UPDATE categories SET name = ?, type = ? WHERE id = ? AND user_id = ?"
  );
  const insertCategory = db.prepare(
    "INSERT INTO categories (id, user_id, name, type, color, external_id) VALUES (?, ?, ?, ?, ?, ?)"
  );
  let catCount = 0;
  for (const row of cats) {
    const [externalId, name, tipo] = row;
    if (!externalId || !name) continue;
    const type = tipo === "Receita" ? "receita" : "despesa";
    const existing = db
      .prepare("SELECT id FROM categories WHERE user_id = ? AND external_id = ?")
      .get(user.id, externalId);
    if (existing) {
      upsertCategory.run(name, type, existing.id, user.id);
      catMap.set(externalId, existing.id);
    } else {
      const id = crypto.randomUUID();
      insertCategory.run(id, user.id, name, type, null, externalId);
      catMap.set(externalId, id);
    }
    catCount += 1;
  }

  const accMap = new Map();
  const methodMap = new Map();
  const insertAccount = db.prepare(
    "INSERT INTO accounts (id, user_id, name, kind, is_food_benefit, external_id) VALUES (?, ?, ?, ?, ?, ?)"
  );
  const insertMethod = db.prepare(
    "INSERT INTO payment_methods (id, user_id, name, external_id) VALUES (?, ?, ?, ?)"
  );
  for (const row of pags) {
    const [externalId, name, , food] = row;
    if (!externalId || !name) continue;
    const isBenefit = String(food).toUpperCase() === "TRUE";
    const kind = isBenefit ? "benefit" : name === "À vista" ? "cash" : "bank";

    let acc = db
      .prepare("SELECT id FROM accounts WHERE user_id = ? AND external_id = ?")
      .get(user.id, externalId);
    if (acc) {
      db.prepare(
        "UPDATE accounts SET name = ?, kind = ?, is_food_benefit = ? WHERE id = ? AND user_id = ?"
      ).run(name, kind, isBenefit ? 1 : 0, acc.id, user.id);
    } else {
      const id = crypto.randomUUID();
      insertAccount.run(id, user.id, name, kind, isBenefit ? 1 : 0, externalId);
      acc = { id };
    }
    accMap.set(externalId, acc.id);

    let method = db
      .prepare("SELECT id FROM payment_methods WHERE user_id = ? AND external_id = ?")
      .get(user.id, externalId);
    if (method) {
      db.prepare("UPDATE payment_methods SET name = ? WHERE id = ? AND user_id = ?").run(
        name,
        method.id,
        user.id
      );
    } else {
      const id = crypto.randomUUID();
      insertMethod.run(id, user.id, name, externalId);
      method = { id };
    }
    methodMap.set(externalId, method.id);
  }

  db.prepare("DELETE FROM transactions WHERE user_id = ? AND source = 'planilha'").run(user.id);
  db.prepare(
    "DELETE FROM recurring_rules WHERE user_id = ? AND external_id LIKE 'sheet:%'"
  ).run(user.id);

  const insertTx = db.prepare(
    `INSERT INTO transactions
      (id, user_id, type, date, amount_cents, description, category_id, account_id, method_id, status, source, external_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planilha', ?, ?)`
  );

  let imported = 0;
  let skipped = 0;
  const years = {};

  db.exec("BEGIN");
  try {
    for (const row of lanc) {
      const [externalId, tipo, data, valor, descricao, categoria, forma, conta, pago] = row;
      const type = tipo === "Receita" ? "receita" : tipo === "Despesa" ? "despesa" : null;
      const date = toISO(data);
      const cents = parseMoneyToCents(valor);
      if (!externalId || !type || !date || cents === null || cents === 0) {
        skipped += 1;
        continue;
      }
      const status = String(pago).toUpperCase() === "TRUE" ? "confirmado" : "previsto";
      insertTx.run(
        crypto.randomUUID(),
        user.id,
        type,
        date,
        Math.abs(cents),
        descricao || "",
        catMap.get(categoria) ?? null,
        accMap.get(conta) ?? null,
        methodMap.get(forma) ?? null,
        status,
        `sheet:${externalId}`,
        "Importado da planilha do Google Sheets"
      );
      imported += 1;
      const year = date.slice(0, 4);
      years[year] = (years[year] || 0) + 1;
    }

    const insertRec = db.prepare(
      `INSERT INTO recurring_rules
        (id, user_id, type, amount_cents, description, category_id, account_id, method_id, frequency, next_date, active, external_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'mensal', ?, 1, ?)`
    );
    let recurring = 0;
    for (const row of recs) {
      const [externalId, tipo, data, valor, descricao, categoria, forma, conta] = row;
      const type = tipo === "Receita" ? "receita" : tipo === "Despesa" ? "despesa" : null;
      const cents = parseMoneyToCents(valor);
      if (!externalId || !type || cents === null) continue;
      insertRec.run(
        crypto.randomUUID(),
        user.id,
        type,
        Math.abs(cents),
        descricao || "",
        catMap.get(categoria) ?? null,
        accMap.get(conta) ?? null,
        methodMap.get(forma) ?? null,
        toISO(data),
        `sheet:${externalId}`
      );
      recurring += 1;
    }

    db.exec("COMMIT");

    console.log("\nImportação concluída.");
    console.log(`  Categorias: ${catCount}`);
    console.log(`  Contas/formas: ${pags.length}`);
    console.log(`  Lançamentos importados: ${imported} (ignorados: ${skipped})`);
    console.log(`  Lançamentos recorrentes: ${recurring}`);
    console.log(`  Por ano: ${JSON.stringify(years)}`);
    console.log(`\n  Login: ${EMAIL}`);
    console.log(`  Senha: ${PASSWORD}`);
    console.log(`  Última atualização importada: ${toISOWithTime(lanc[lanc.length - 1]?.[9] || "") ?? "-"}`);
    console.log("\nBackup dos CSVs em data/sheets-backup/");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

main().catch((error) => {
  console.error("Erro na importação:", error);
  process.exit(1);
});
