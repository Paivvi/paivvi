import { getDb } from "@/lib/db";
import { generateResetCode, hashPassword, verifyPassword } from "@/lib/password";

export type VerificationPurpose = "signup" | "email_change";

const CODE_TTL_MINUTES = 15;
const RESEND_COOLDOWN_SECONDS = 60;

type VerificationRow = {
  id: string;
  user_id: string | null;
  email: string;
  purpose: VerificationPurpose;
  code_hash: string;
  expires_at: string;
};

let schemaReady: Promise<void> | null = null;

/** Cria a estrutura de verificação também em bancos já existentes. */
export async function ensureEmailVerificationSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = getDb();
      await db
        .prepare("ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TEXT")
        .run();
      await db
        .prepare(
          `CREATE TABLE IF NOT EXISTS email_verifications (
             id TEXT PRIMARY KEY,
             user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
             email TEXT NOT NULL,
             purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'email_change')),
             code_hash TEXT NOT NULL,
             expires_at TEXT NOT NULL,
             used_at TEXT,
             created_at TEXT NOT NULL DEFAULT (to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
           )`
        )
        .run();
      await db
        .prepare(
          "CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id, created_at)"
        )
        .run();
      await db
        .prepare(
          "CREATE INDEX IF NOT EXISTS idx_email_verifications_email ON email_verifications(email, purpose, created_at)"
        )
        .run();
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

/**
 * Gera e salva um código de 6 dígitos. Não envia e-mail: quem chama decide
 * como avisar o usuário e pode abortar se o envio falhar.
 */
export async function createEmailCode(input: {
  userId: string;
  email: string;
  purpose: VerificationPurpose;
}): Promise<{ code: string } | { code: null; reason: "recent" }> {
  await ensureEmailVerificationSchema();
  const db = getDb();

  const recent = await db
    .prepare(
      `SELECT id FROM email_verifications
       WHERE email = ? AND purpose = ? AND used_at IS NULL
         AND created_at > to_char(
           now() AT TIME ZONE 'UTC' - interval '${RESEND_COOLDOWN_SECONDS} seconds',
           'YYYY-MM-DD HH24:MI:SS'
         )
       LIMIT 1`
    )
    .get(input.email, input.purpose);
  if (recent) return { code: null, reason: "recent" };

  const code = generateResetCode();
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000).toISOString();

  await db
    .prepare(
      `DELETE FROM email_verifications
       WHERE email = ? AND purpose = ?
         AND (used_at IS NOT NULL OR expires_at < ?)`
    )
    .run(input.email, input.purpose, new Date().toISOString());

  await db
    .prepare(
      `INSERT INTO email_verifications
         (id, user_id, email, purpose, code_hash, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      crypto.randomUUID(),
      input.userId,
      input.email,
      input.purpose,
      hashPassword(code),
      expiresAt
    );

  return { code };
}

/** Confere o código, consome o registro e remove os demais códigos do mesmo par. */
export async function verifyEmailCode(input: {
  email: string;
  purpose: VerificationPurpose;
  code: string;
  userId?: string;
}): Promise<VerificationRow | null> {
  await ensureEmailVerificationSchema();
  const db = getDb();

  const baseSql =
    `SELECT id, user_id, email, purpose, code_hash, expires_at
     FROM email_verifications
     WHERE email = ? AND purpose = ? AND used_at IS NULL`;
  const rows = input.userId
    ? await db
        .prepare(`${baseSql} AND user_id = ? ORDER BY created_at DESC LIMIT 5`)
        .all<VerificationRow>(input.email, input.purpose, input.userId)
    : await db
        .prepare(`${baseSql} ORDER BY created_at DESC LIMIT 5`)
        .all<VerificationRow>(input.email, input.purpose);

  const now = Date.now();
  const match = rows.find(
    (row) =>
      new Date(row.expires_at).getTime() >= now && verifyPassword(input.code, row.code_hash)
  );
  if (!match) return null;

  await db
    .prepare("UPDATE email_verifications SET used_at = ? WHERE id = ?")
    .run(new Date().toISOString(), match.id);
  await db
    .prepare(
      `DELETE FROM email_verifications
       WHERE email = ? AND purpose = ? AND used_at IS NULL`
    )
    .run(input.email, input.purpose);

  return match;
}

/** Cadastro pendente impede o login até a confirmação do e-mail. */
export async function hasPendingSignup(userId: string): Promise<boolean> {
  await ensureEmailVerificationSchema();
  const row = await getDb()
    .prepare(
      `SELECT id FROM email_verifications
       WHERE user_id = ? AND purpose = 'signup' AND used_at IS NULL AND expires_at > ?
       LIMIT 1`
    )
    .get(userId, new Date().toISOString());
  return Boolean(row);
}
