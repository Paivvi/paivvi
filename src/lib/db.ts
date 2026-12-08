import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

type Row = Record<string, unknown>;

const globalForDb = globalThis as unknown as { __financasPool?: Pool };

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL não configurada. Rode `neon env pull` ou defina a variável no .env.local."
    );
  }

  const pool = new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX ?? 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  // Na Vercel, libera conexões ociosas antes da função ser suspensa.
  if (process.env.VERCEL) {
    attachDatabasePool(pool);
  }

  return pool;
}

export function getPool(): Pool {
  if (!globalForDb.__financasPool) {
    globalForDb.__financasPool = createPool();
  }
  return globalForDb.__financasPool;
}

// Mantém o SQL existente com `?` e converte para os placeholders `$1..$n` do Postgres.
function toPostgres(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

export interface Statement {
  all<T = Row>(...params: unknown[]): Promise<T[]>;
  get<T = Row>(...params: unknown[]): Promise<T | undefined>;
  run(...params: unknown[]): Promise<{ changes: number; rowCount: number }>;
}

/**
 * Fachada mínima no formato do driver SQLite anterior (`prepare().all/get/run`),
 * porém assíncrona, executada sobre o Postgres do Neon via `pg`.
 */
export function getDb() {
  return {
    prepare(sql: string): Statement {
      const text = toPostgres(sql);
      return {
        async all<T = Row>(...params: unknown[]): Promise<T[]> {
          const result = await getPool().query(text, params);
          return result.rows as T[];
        },
        async get<T = Row>(...params: unknown[]): Promise<T | undefined> {
          const result = await getPool().query(text, params);
          return result.rows[0] as T | undefined;
        },
        async run(...params: unknown[]) {
          const result = await getPool().query(text, params);
          const changes = result.rowCount ?? 0;
          return { changes, rowCount: changes };
        },
      };
    },
  };
}

export async function queryRows<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await getPool().query(toPostgres(sql), params);
  return result.rows as T[];
}

export async function closePool(): Promise<void> {
  if (globalForDb.__financasPool) {
    await globalForDb.__financasPool.end();
    globalForDb.__financasPool = undefined;
  }
}
