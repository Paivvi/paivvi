import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Client } from "pg";

const TABLES = [
  {
    name: "users",
    columns: ["id", "name", "email", "password_hash", "capture_token", "created_at"],
  },
  {
    name: "accounts",
    columns: [
      "id",
      "user_id",
      "name",
      "kind",
      "initial_balance_cents",
      "is_food_benefit",
      "external_id",
      "archived",
      "created_at",
    ],
  },
  {
    name: "payment_methods",
    columns: ["id", "user_id", "name", "external_id", "archived", "created_at"],
  },
  {
    name: "categories",
    columns: [
      "id",
      "user_id",
      "name",
      "type",
      "color",
      "icon",
      "external_id",
      "archived",
      "created_at",
    ],
  },
  {
    name: "transactions",
    columns: [
      "id",
      "user_id",
      "type",
      "date",
      "amount_cents",
      "description",
      "category_id",
      "account_id",
      "method_id",
      "status",
      "source",
      "external_id",
      "notes",
      "created_at",
      "updated_at",
    ],
  },
  {
    name: "recurring_rules",
    columns: [
      "id",
      "user_id",
      "type",
      "amount_cents",
      "description",
      "category_id",
      "account_id",
      "method_id",
      "frequency",
      "next_date",
      "active",
      "external_id",
      "created_at",
    ],
  },
  {
    name: "inbox",
    columns: [
      "id",
      "user_id",
      "raw_text",
      "parsed_amount_cents",
      "parsed_type",
      "parsed_date",
      "status",
      "created_at",
    ],
  },
];

const CHUNK_SIZE = 250;

const sqlitePath =
  process.argv[2] || path.join(process.cwd(), "data", "finance.db");
const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!fs.existsSync(sqlitePath)) {
  console.error(`Banco SQLite não encontrado em ${sqlitePath}.`);
  process.exit(1);
}
if (!connectionString) {
  console.error("Defina DATABASE_URL_UNPOOLED ou DATABASE_URL no .env.local.");
  process.exit(1);
}

const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
const client = new Client({ connectionString });

function rowsFor(table) {
  const existing = new Set(
    sqlite.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name)
  );
  const columns = TABLES.find((item) => item.name === table).columns.filter((column) =>
    existing.has(column)
  );
  const rows = sqlite.prepare(`SELECT ${columns.join(", ")} FROM ${table}`).all();
  return { columns, rows };
}

function placeholders(columns, rowCount) {
  const parts = [];
  for (let row = 0; row < rowCount; row += 1) {
    const offset = row * columns.length;
    parts.push(`(${columns.map((_, index) => `$${offset + index + 1}`).join(", ")})`);
  }
  return parts.join(", ");
}

try {
  await client.connect();
  await client.query("BEGIN");

  for (const table of TABLES) {
    const { columns, rows } = rowsFor(table.name);
    if (!rows.length) {
      console.log(`${table.name}: 0 linhas`);
      continue;
    }

    for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
      const chunk = rows.slice(start, start + CHUNK_SIZE);
      const values = chunk.flatMap((row) => columns.map((column) => row[column] ?? null));
      const sql = `INSERT INTO ${table.name} (${columns.join(", ")}) VALUES ${placeholders(
        columns,
        chunk.length
      )} ON CONFLICT DO NOTHING`;
      await client.query(sql, values);
    }

    console.log(`${table.name}: ${rows.length} linhas enviadas`);
  }

  await client.query("COMMIT");

  console.log("\nConferência (Postgres):");
  for (const table of TABLES) {
    const result = await client.query(`SELECT COUNT(*)::int AS total FROM ${table.name}`);
    console.log(`  ${table.name}: ${result.rows[0].total}`);
  }
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("Falha na migração:", error.message);
  process.exitCode = 1;
} finally {
  sqlite.close();
  await client.end();
}
