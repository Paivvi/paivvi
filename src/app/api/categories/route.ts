import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { normalizeHexColor, PALETTE } from "@/lib/defaults";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim();
  const type = body?.type === "receita" ? "receita" : body?.type === "despesa" ? "despesa" : null;
  if (name.length < 1) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });
  if (!type) return NextResponse.json({ error: "Tipo inválido." }, { status: 400 });

  const db = getDb();
  const count = await db
    .prepare("SELECT COUNT(*) AS total FROM categories WHERE user_id = ?")
    .get<{ total: number }>(user.dataUserId);
  const maxRow = await db
    .prepare(
      "SELECT COALESCE(MAX(sort_order), -1) AS max FROM categories WHERE user_id = ? AND type = ?"
    )
    .get<{ max: number }>(user.dataUserId, type);
  const color = normalizeHexColor(
    body?.color,
    PALETTE[Number(count?.total ?? 0) % PALETTE.length]
  );

  const id = crypto.randomUUID();
  await db
    .prepare(
      "INSERT INTO categories (id, user_id, name, type, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(
      id,
      user.dataUserId,
      name.slice(0, 60),
      type,
      color,
      Number(maxRow?.max ?? -1) + 1
    );
  revalidateData(CACHE_TAGS.lookups);
  return NextResponse.json({ ok: true, id });
}
