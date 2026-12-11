import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { cardInvoiceFor } from "@/lib/cards";
import { isCashMethod } from "@/lib/payment-methods";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const db = getDb();
  const existing = await db
    .prepare(
      "SELECT name, is_credit_card, closing_day, due_day FROM payment_methods WHERE id = ? AND user_id = ?"
    )
    .get<{
      name: string;
      is_credit_card: number;
      closing_day: number | null;
      due_day: number | null;
    }>(id, user.dataUserId);
  if (!existing) {
    return NextResponse.json({ error: "Forma não encontrada." }, { status: 404 });
  }

  const name =
    body.name !== undefined ? String(body.name).trim().slice(0, 60) : existing.name;
  if (!name) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });
  if (!isCashMethod(existing) && isCashMethod({ name })) {
    return NextResponse.json(
      { error: "O nome À vista é reservado para a forma obrigatória." },
      { status: 400 }
    );
  }
  const isCreditCard = body.is_credit_card !== undefined
    ? body.is_credit_card
      ? 1
      : 0
    : existing.is_credit_card;

  if (isCashMethod(existing)) {
    if (name !== existing.name) {
      return NextResponse.json(
        { error: "A forma À vista é obrigatória e não pode ser renomeada." },
        { status: 400 }
      );
    }
    if (isCreditCard === 1) {
      return NextResponse.json(
        { error: "A forma À vista não pode ser configurada como cartão." },
        { status: 400 }
      );
    }
  }

  const closingDay =
    body.closing_day !== undefined
      ? body.closing_day === null || body.closing_day === ""
        ? null
        : Math.min(31, Math.max(1, Math.round(Number(body.closing_day))))
      : existing.closing_day;
  const dueDay =
    body.due_day !== undefined
      ? body.due_day === null || body.due_day === ""
        ? null
        : Math.min(31, Math.max(1, Math.round(Number(body.due_day))))
      : existing.due_day;

  const result = await db
    .prepare(
      "UPDATE payment_methods SET name = ?, is_credit_card = ?, closing_day = ?, due_day = ? WHERE id = ? AND user_id = ?"
    )
    .run(name, isCreditCard, closingDay, dueDay, id, user.dataUserId);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: "Forma não encontrada." }, { status: 404 });
  }

  // Mantém as faturas antigas coerentes quando o fechamento/vencimento muda.
  if (isCreditCard) {
    const rows = await db
      .prepare(
        "SELECT id, date FROM transactions WHERE user_id = ? AND method_id = ? AND type = 'despesa'"
      )
      .all<{ id: string; date: string }>(user.dataUserId, id);
    const update = db.prepare(
      "UPDATE transactions SET invoice_month = ?, due_date = ? WHERE id = ? AND user_id = ?"
    );
    for (const row of rows) {
      const invoice = cardInvoiceFor(row.date, { closing_day: closingDay, due_day: dueDay });
      await update.run(invoice.invoiceMonth, invoice.dueDate, row.id, user.dataUserId);
    }
  }

  revalidateData(CACHE_TAGS.lookups, CACHE_TAGS.cards, CACHE_TAGS.transactions);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { id } = await ctx.params;
  const existing = await getDb()
    .prepare("SELECT name FROM payment_methods WHERE id = ? AND user_id = ?")
    .get<{ name: string }>(id, user.dataUserId);
  if (!existing) return NextResponse.json({ error: "Forma não encontrada." }, { status: 404 });
  if (isCashMethod(existing)) {
    return NextResponse.json(
      { error: "A forma À vista é obrigatória e não pode ser arquivada." },
      { status: 400 }
    );
  }

  const result = await getDb()
    .prepare("UPDATE payment_methods SET archived = 1 WHERE id = ? AND user_id = ?")
    .run(id, user.dataUserId);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: "Forma não encontrada." }, { status: 404 });
  }
  revalidateData(CACHE_TAGS.lookups, CACHE_TAGS.cards);
  return NextResponse.json({ ok: true });
}
