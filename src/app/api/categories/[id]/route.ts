import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { normalizeHexColor, PALETTE } from "@/lib/defaults";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const db = getDb();
  const existing = await db
    .prepare("SELECT * FROM categories WHERE id = ? AND user_id = ?")
    .get<{ name: string; color: string | null }>(id, user.dataUserId);
  if (!existing) return NextResponse.json({ error: "Categoria não encontrada." }, { status: 404 });

  const name = body.name !== undefined ? String(body.name).trim().slice(0, 60) : existing.name;
  if (!name) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });
  const color =
    body.color !== undefined
      ? normalizeHexColor(body.color, existing.color ?? PALETTE[0])
      : existing.color;

  await db
    .prepare("UPDATE categories SET name = ?, color = ? WHERE id = ? AND user_id = ?")
    .run(name, color, id, user.dataUserId);
  revalidateData(CACHE_TAGS.lookups);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const result = await getDb()
    .prepare("UPDATE categories SET archived = 1 WHERE id = ? AND user_id = ?")
    .run(id, user.dataUserId);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: "Categoria não encontrada." }, { status: 404 });
  }
  revalidateData(CACHE_TAGS.lookups);
  return NextResponse.json({ ok: true });
}
