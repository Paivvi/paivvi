import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { newToken } from "./password";
import {
  SESSION_COOKIE as COOKIE,
  SESSION_MAX_AGE_SECONDS as MAX_AGE_SECONDS,
  SESSION_RENEW_WINDOW_SECONDS,
} from "./session-config";
import type { SessionUser, User } from "./types";

export async function createSession(userId: string): Promise<void> {
  const db = getDb();
  const token = newToken(32);
  const expires = new Date(Date.now() + MAX_AGE_SECONDS * 1000).toISOString();
  await db
    .prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
    .run(token, userId, expires);
  await db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(new Date().toISOString());

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    await getDb().prepare("DELETE FROM sessions WHERE token = ?").run(token);
  }
  store.delete(COOKIE);
}

function toSessionUser(row: User): SessionUser {
  const dataUserId = row.household_id || row.id;
  return {
    ...row,
    authId: row.id,
    dataUserId,
    isOwner: dataUserId === row.id,
  };
}

async function loadCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;

  const now = new Date();
  const nowIso = now.toISOString();
  const nextExpiry = new Date(now.getTime() + MAX_AGE_SECONDS * 1000).toISOString();
  const renewBefore = new Date(
    now.getTime() + (MAX_AGE_SECONDS - SESSION_RENEW_WINDOW_SECONDS) * 1000
  ).toISOString();

  // Sessão deslizante: estende a validade no banco (no máximo uma vez por dia)
  // e devolve o usuário apenas se a sessão ainda era válida no momento do acesso.
  const row = await getDb()
    .prepare(
      `WITH renewed AS (
         UPDATE sessions
         SET expires_at = ?
         WHERE token = ? AND expires_at > ? AND expires_at < ?
       )
       SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ?`
    )
    .get<User>(nextExpiry, token, nowIso, renewBefore, token, nowIso);

  return row ? toSessionUser(row) : null;
}

/**
 * Versão sem memoização: usada nas rotas de API, onde não há renderização de
 * Server Components e cada chamada deve validar a sessão de novo.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  return loadCurrentUser();
}

/**
 * Dentro de uma mesma requisição, layout e página podem chamar `requireUser`.
 * O `cache` do React garante uma única consulta de sessão por requisição.
 */
const getRequestUser = cache(loadCurrentUser);

export async function requireUser(): Promise<SessionUser> {
  const user = await getRequestUser();
  if (!user) redirect("/login");
  return user;
}

export async function userByCaptureToken(token: string): Promise<SessionUser | null> {
  if (!token) return null;
  const row = await getDb()
    .prepare("SELECT * FROM users WHERE capture_token = ?")
    .get<User>(token);
  return row ? toSessionUser(row) : null;
}
