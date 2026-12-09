import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { parseMoneyToCents } from "@/lib/money";

const KINDS = ["bank", "cash", "benefit", "investment", "card"];
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const db = getDb();
  const existing = await db
    .prepare("SELECT * FROM accounts WHERE id = ? AND user_id = ?")
    .get<{
      name: string;
      kind: string;
      initial_balance_cents: number;
      include_in_total: number;
    }>(id, user.dataUserId);
  if (!existing) return NextResponse.json({ error: "Conta não encontrada." }, { status: 404 });

  const name = body.name !== undefined ? String(body.name).trim().slice(0, 60) : existing.name;
  if (!name) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });
  const kind = KINDS.includes(String(body.kind)) ? String(body.kind) : existing.kind;

  let cents = existing.initial_balance_cents;
  if (typeof body.initial_balance_cents === "number") {
    cents = Math.round(body.initial_balance_cents);
  } else if (body.initial_balance !== undefined) {
    cents = parseMoneyToCents(String(body.initial_balance)) ?? 0;
  }

  const includeInTotal =
    body.include_in_total !== undefined
      ? body.include_in_total
        ? 1
        : 0
      : kind === "benefit"
        ? 0
        : existing.include_in_total;

  await db
    .prepare(
      "UPDATE accounts SET name = ?, kind = ?, initial_balance_cents = ?, is_food_benefit = ?, include_in_total = ? WHERE id = ? AND user_id = ?"
    )
    .run(
      name,
      kind,
      cents,
      kind === "benefit" ? 1 : 0,
      includeInTotal,
      id,
      user.dataUserId
    );

  revalidateData(CACHE_TAGS.lookups, CACHE_TAGS.accounts);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const result = await getDb()
    .prepare("UPDATE accounts SET archived = 1 WHERE id = ? AND user_id = ?")
    .run(id, user.dataUserId);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: "Conta não encontrada." }, { status: 404 });
  }
  revalidateData(CACHE_TAGS.lookups, CACHE_TAGS.accounts);
  return NextResponse.json({ ok: true });
}
