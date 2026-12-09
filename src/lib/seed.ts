import crypto from "node:crypto";
import { getDb } from "./db";
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES, DEFAULT_METHODS } from "./defaults";

export async function seedDefaults(userId: string): Promise<void> {
  const db = getDb();
  const insertCategory = db.prepare(
    "INSERT INTO categories (id, user_id, name, type, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)"
  );
  let categoryOrder = 0;
  for (const c of DEFAULT_CATEGORIES) {
    await insertCategory.run(
      crypto.randomUUID(),
      userId,
      c.name,
      c.type,
      c.color,
      categoryOrder++
    );
  }

  const insertAccount = db.prepare(
    "INSERT INTO accounts (id, user_id, name, kind, is_food_benefit, include_in_total, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );
  let accountOrder = 0;
  for (const a of DEFAULT_ACCOUNTS) {
    await insertAccount.run(
      crypto.randomUUID(),
      userId,
      a.name,
      a.kind,
      a.kind === "benefit" ? 1 : 0,
      a.kind === "benefit" ? 0 : 1,
      accountOrder++
    );
  }

  const insertMethod = db.prepare(
    "INSERT INTO payment_methods (id, user_id, name, sort_order) VALUES (?, ?, ?, ?)"
  );
  let methodOrder = 0;
  for (const name of DEFAULT_METHODS) {
    await insertMethod.run(crypto.randomUUID(), userId, name, methodOrder++);
  }
}
