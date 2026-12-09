import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { monthEnd } from "@/lib/dates";
import { insertTransaction, normalizeTxInput } from "@/lib/tx";
import type { RecurringRule } from "@/lib/types";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const month = String(body?.month ?? "");
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: "Mês inválido." }, { status: 400 });
  }

  const db = getDb();
  const rules = await db
    .prepare(
      "SELECT * FROM recurring_rules WHERE user_id = ? AND active = 1 AND frequency = 'mensal'"
    )
    .all<RecurringRule>(user.dataUserId);
  const lastDay = Number(monthEnd(month).slice(8, 10));
  let created = 0;
  let skipped = 0;

  for (const rule of rules) {
    const externalId = `padrao:${rule.id}:${month}`;
    const existing = await db
      .prepare("SELECT id FROM transactions WHERE user_id = ? AND external_id = ?")
      .get<{ id: string }>(user.dataUserId, externalId);
    if (existing) {
      skipped += 1;
      continue;
    }

    const rawDay = rule.next_date ? Number(rule.next_date.slice(8, 10)) : 1;
    const day = Math.min(Math.max(1, Number.isFinite(rawDay) ? rawDay : 1), lastDay);
    const date = `${month}-${String(day).padStart(2, "0")}`;

    const normalized = await normalizeTxInput(
      {
        type: rule.type,
        date,
        amount_cents: rule.amount_cents,
        description: rule.description,
        category_id: rule.category_id,
        account_id: rule.account_id,
        method_id: rule.type === "receita" ? null : rule.method_id,
        status: "previsto",
        source: "padrao",
        external_id: externalId,
      },
      user.dataUserId
    );
    if (!normalized.ok) continue;
    await insertTransaction(user.dataUserId, normalized.value);
    created += 1;
  }

  if (created > 0) {
    revalidateData(CACHE_TAGS.transactions, CACHE_TAGS.cards);
  }
  return NextResponse.json({ ok: true, created, skipped });
}
