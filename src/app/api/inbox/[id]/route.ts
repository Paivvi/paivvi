import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { insertTransaction, normalizeTxInput } from "@/lib/tx";
import type { InboxItem } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const db = getDb();
  const item = await db
    .prepare("SELECT * FROM inbox WHERE id = ? AND user_id = ?")
    .get<InboxItem>(id, user.dataUserId);
  if (!item) return NextResponse.json({ error: "Item não encontrado." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action =
    body?.action === "discard" ? "discard" : body?.action === "resolve" ? "resolve" : "accept";

  if (action === "discard" || action === "resolve") {
    await db
      .prepare("UPDATE inbox SET status = ? WHERE id = ? AND user_id = ?")
      .run(action === "discard" ? "descartado" : "aceito", id, user.dataUserId);
    revalidateData(CACHE_TAGS.inbox);
    return NextResponse.json({ ok: true });
  }

  const amount =
    body?.amount_cents ?? body?.amount ?? item.parsed_amount_cents ?? null;
  if (amount === null || amount === "") {
    return NextResponse.json({ error: "Informe o valor do lançamento." }, { status: 400 });
  }

  const normalized = await normalizeTxInput(
    {
      type: body?.type ?? item.parsed_type ?? "despesa",
      date: body?.date ?? item.parsed_date ?? new Date().toISOString().slice(0, 10),
      amount_cents: typeof amount === "number" ? amount : undefined,
      amount: typeof amount === "number" ? undefined : String(amount),
      description: body?.description ?? item.raw_text,
      category_id: body?.category_id ?? null,
      account_id: body?.account_id ?? null,
      method_id: body?.method_id ?? null,
      status: body?.status ?? "previsto",
      source: "atalho",
    },
    user.dataUserId
  );

  if (!normalized.ok) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }

  if (!normalized.value.description) {
    return NextResponse.json({ error: "Informe a descrição." }, { status: 400 });
  }
  if (!normalized.value.category_id) {
    return NextResponse.json({ error: "Escolha a categoria." }, { status: 400 });
  }
  if (!normalized.value.account_id) {
    return NextResponse.json({ error: "Escolha a conta." }, { status: 400 });
  }
  if (normalized.value.type === "despesa" && !normalized.value.method_id) {
    return NextResponse.json({ error: "Escolha a forma de pagamento." }, { status: 400 });
  }

  const txId = await insertTransaction(user.dataUserId, normalized.value);
  await db.prepare("UPDATE inbox SET status = 'aceito' WHERE id = ? AND user_id = ?").run(id, user.dataUserId);
  revalidateData(CACHE_TAGS.inbox, CACHE_TAGS.transactions, CACHE_TAGS.cards);
  return NextResponse.json({ ok: true, id: txId });
}
