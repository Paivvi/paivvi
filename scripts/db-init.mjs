import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!connectionString) {
  console.error("Defina DATABASE_URL_UNPOOLED ou DATABASE_URL no .env.local.");
  process.exit(1);
}

const schemaPath = path.join(process.cwd(), "schema.sql");
const sql = fs.readFileSync(schemaPath, "utf8");

const client = new Client({ connectionString });

try {
  await client.connect();
  await client.query(sql);
  console.log("Schema aplicado com sucesso no Lakebase Postgres.");
} catch (error) {
  console.error("Falha ao aplicar o schema:", error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
