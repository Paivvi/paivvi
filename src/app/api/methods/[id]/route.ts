import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });

  const result = await getDb()
    .prepare("UPDATE payment_methods SET name = ? WHERE id = ? AND user_id = ?")
    .run(name.slice(0, 60), id, user.id);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: "Forma não encontrada." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const result = await getDb()
    .prepare("UPDATE payment_methods SET archived = 1 WHERE id = ? AND user_id = ?")
    .run(id, user.id);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: "Forma não encontrada." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
