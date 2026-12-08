import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const db = getDb();
  const existing = await db
    .prepare("SELECT name, is_credit_card FROM payment_methods WHERE id = ? AND user_id = ?")
    .get<{ name: string; is_credit_card: number }>(id, user.dataUserId);
  if (!existing) {
    return NextResponse.json({ error: "Forma não encontrada." }, { status: 404 });
  }

  const name =
    body.name !== undefined ? String(body.name).trim().slice(0, 60) : existing.name;
  if (!name) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });
  const isCreditCard =
    body.is_credit_card !== undefined
      ? body.is_credit_card
        ? 1
        : 0
      : existing.is_credit_card;

  const result = await db
    .prepare(
      "UPDATE payment_methods SET name = ?, is_credit_card = ? WHERE id = ? AND user_id = ?"
    )
    .run(name, isCreditCard, id, user.dataUserId);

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
    .run(id, user.dataUserId);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: "Forma não encontrada." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
