import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { DEFAULT_CATEGORIES } from "@/lib/defaults";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const db = getDb();
  const [existing, maxRow] = await Promise.all([
    db
      .prepare("SELECT name, type FROM categories WHERE user_id = ?")
      .all<{ name: string; type: string }>(user.dataUserId),
    db
      .prepare(
        "SELECT COALESCE(MAX(sort_order), -1) AS max FROM categories WHERE user_id = ?"
      )
      .get<{ max: number }>(user.dataUserId),
  ]);

  const existingKeys = new Set(
    existing.map((item) => `${item.type}:${item.name.trim().toLowerCase()}`)
  );
  const insert = db.prepare(
    "INSERT INTO categories (id, user_id, name, type, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)"
  );
  let nextOrder = Number(maxRow?.max ?? -1) + 1;
  let added = 0;

  for (const category of DEFAULT_CATEGORIES) {
    const key = `${category.type}:${category.name.trim().toLowerCase()}`;
    if (existingKeys.has(key)) continue;
    await insert.run(
      crypto.randomUUID(),
      user.dataUserId,
      category.name,
      category.type,
      category.color,
      nextOrder++
    );
    existingKeys.add(key);
    added += 1;
  }

  if (added > 0) revalidateData(CACHE_TAGS.lookups);
  return NextResponse.json({ ok: true, added });
}
