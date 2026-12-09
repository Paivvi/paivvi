import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";

const TABLES = {
  categories: "categories",
  accounts: "accounts",
  methods: "payment_methods",
} as const;

type Resource = keyof typeof TABLES;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const resource = String(body?.resource ?? "") as Resource;
  const ids = Array.isArray(body?.ids)
    ? body.ids.filter((item): item is string => typeof item === "string")
    : [];

  if (!(resource in TABLES) || ids.length === 0) {
    return NextResponse.json({ error: "Ordem inválida." }, { status: 400 });
  }

  const db = getDb();
  const table = TABLES[resource];
  const placeholders = ids.map(() => "?").join(", ");
  const rows = await db
    .prepare(`SELECT id FROM ${table} WHERE user_id = ? AND id IN (${placeholders})`)
    .all<{ id: string }>(user.dataUserId, ...ids);
  const valid = new Set(rows.map((row) => row.id));

  const update = db.prepare(
    `UPDATE ${table} SET sort_order = ? WHERE id = ? AND user_id = ?`
  );
  let order = 0;
  for (const id of ids) {
    if (!valid.has(id)) continue;
    await update.run(order, id, user.dataUserId);
    order += 1;
  }

  revalidateData(
    CACHE_TAGS.lookups,
    CACHE_TAGS.accounts,
    CACHE_TAGS.cards,
    CACHE_TAGS.recurring
  );
  return NextResponse.json({ ok: true });
}
