import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { newToken } from "./password";
import type { User } from "./types";

const COOKIE = "paivvi_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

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

export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;

  const row = await getDb()
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ?`
    )
    .get<User>(token, new Date().toISOString());

  return row ?? null;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function userByCaptureToken(token: string): Promise<User | null> {
  if (!token) return null;
  const row = await getDb()
    .prepare("SELECT * FROM users WHERE capture_token = ?")
    .get<User>(token);
  return row ?? null;
}
