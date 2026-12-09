import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { parseMoneyToCents } from "@/lib/money";

const KINDS = ["bank", "cash", "benefit", "investment", "card"];

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim();
  const kind = KINDS.includes(String(body?.kind)) ? String(body?.kind) : "bank";
  if (!name) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });

  const cents =
    typeof body?.initial_balance_cents === "number"
      ? Math.round(body.initial_balance_cents)
      : parseMoneyToCents(String(body?.initial_balance ?? "")) ?? 0;

  const db = getDb();
  const maxRow = await db
    .prepare("SELECT COALESCE(MAX(sort_order), -1) AS max FROM accounts WHERE user_id = ?")
    .get<{ max: number }>(user.dataUserId);
  const includeInTotal =
    body?.include_in_total !== undefined
      ? body.include_in_total
        ? 1
        : 0
      : kind === "benefit"
        ? 0
        : 1;

  const id = crypto.randomUUID();
  await db
    .prepare(
      "INSERT INTO accounts (id, user_id, name, kind, initial_balance_cents, is_food_benefit, include_in_total, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .run(
      id,
      user.dataUserId,
      name.slice(0, 60),
      kind,
      cents,
      kind === "benefit" ? 1 : 0,
      includeInTotal,
      Number(maxRow?.max ?? -1) + 1
    );

  revalidateData(CACHE_TAGS.lookups, CACHE_TAGS.accounts);
  return NextResponse.json({ ok: true, id });
}
