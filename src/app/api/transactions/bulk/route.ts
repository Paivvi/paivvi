import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { cardInvoiceFor } from "@/lib/cards";
import { getDb } from "@/lib/db";
import type { PaymentMethod, Transaction, TxStatus } from "@/lib/types";

const MAX_BULK = 200;

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const rawIds = Array.isArray(body.ids) ? body.ids : [];
  const ids = Array.from(
    new Set(rawIds.map((id) => String(id ?? "").trim()).filter(Boolean))
  ).slice(0, MAX_BULK);
  if (ids.length === 0) {
    return NextResponse.json({ error: "Selecione ao menos um lançamento." }, { status: 400 });
  }

  let amount: number | null = null;
  if (body.amount_cents !== undefined && body.amount_cents !== null && body.amount_cents !== "") {
    const parsed = Math.round(Number(body.amount_cents));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return NextResponse.json({ error: "Informe um valor maior que zero." }, { status: 400 });
    }
    amount = parsed;
  }

  const status =
    body.status === "previsto" || body.status === "confirmado"
      ? (body.status as TxStatus)
      : undefined;
  const categoryProvided = Object.prototype.hasOwnProperty.call(body, "category_id");
  const accountProvided = Object.prototype.hasOwnProperty.call(body, "account_id");
  const methodProvided = Object.prototype.hasOwnProperty.call(body, "method_id");

  if (
    amount === null &&
    status === undefined &&
    !categoryProvided &&
    !accountProvided &&
    !methodProvided
  ) {
    return NextResponse.json({ error: "Nenhuma alteração informada." }, { status: 400 });
  }

  const db = getDb();

  let categoryId: string | null | undefined;
  let categoryType: string | null = null;
  if (categoryProvided) {
    const value = body.category_id;
    if (value === null || value === "") {
      categoryId = null;
    } else {
      const row = await db
        .prepare("SELECT id, type FROM categories WHERE id = ? AND user_id = ?")
        .get<{ id: string; type: string }>(String(value), user.dataUserId);
      if (!row) return NextResponse.json({ error: "Categoria inválida." }, { status: 400 });
      categoryId = row.id;
      categoryType = row.type;
    }
  }

  let accountId: string | null | undefined;
  if (accountProvided) {
    const value = body.account_id;
    if (value === null || value === "") {
      accountId = null;
    } else {
      const found = await db
        .prepare("SELECT id FROM accounts WHERE id = ? AND user_id = ?")
        .get<{ id: string }>(String(value), user.dataUserId);
      if (!found) return NextResponse.json({ error: "Conta inválida." }, { status: 400 });
      accountId = found.id;
    }
  }

  let methodId: string | null | undefined;
  if (methodProvided) {
    const value = body.method_id;
    if (value === null || value === "") {
      methodId = null;
    } else {
      const found = await db
        .prepare("SELECT id FROM payment_methods WHERE id = ? AND user_id = ?")
        .get<{ id: string }>(String(value), user.dataUserId);
      if (!found) {
        return NextResponse.json({ error: "Forma de pagamento inválida." }, { status: 400 });
      }
      methodId = found.id;
    }
  }

  const placeholders = ids.map(() => "?").join(",");
  const [rows, allMethods] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM transactions WHERE user_id = ? AND id IN (${placeholders})`
      )
      .all<Transaction>(user.dataUserId, ...ids),
    db
      .prepare("SELECT * FROM payment_methods WHERE user_id = ?")
      .all<PaymentMethod>(user.dataUserId),
  ]);
  const methodById = new Map(allMethods.map((method) => [method.id, method]));

  if (rows.length !== ids.length) {
    return NextResponse.json(
      { error: "Um ou mais lançamentos não foram encontrados. Atualize a página e tente novamente." },
      { status: 404 }
    );
  }

  if (categoryType && rows.some((tx) => tx.type !== categoryType)) {
    return NextResponse.json(
      { error: "A categoria escolhida não corresponde ao tipo dos lançamentos selecionados." },
      { status: 400 }
    );
  }

  if (methodProvided && rows.some((tx) => tx.type === "receita")) {
    return NextResponse.json(
      { error: "Receitas não têm forma de pagamento." },
      { status: 400 }
    );
  }

  const update = db.prepare(
    `UPDATE transactions SET amount_cents = ?, category_id = ?, account_id = ?, method_id = ?,
       status = ?, invoice_month = ?, due_date = ?,
       updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
     WHERE id = ? AND user_id = ?`
  );

  let updated = 0;
  for (const tx of rows) {
    const nextAmount = amount ?? tx.amount_cents;
    const nextCategory = categoryProvided ? categoryId ?? null : tx.category_id;
    const nextAccount = accountProvided ? accountId ?? null : tx.account_id;
    const nextMethod =
      tx.type === "receita"
        ? null
        : methodProvided
          ? methodId ?? null
          : tx.method_id;
    const nextStatus = status ?? tx.status;
    const method = nextMethod ? methodById.get(nextMethod) : null;
    const card =
      tx.type === "despesa" && method?.is_credit_card
        ? cardInvoiceFor(tx.date, method)
        : { invoiceMonth: null, dueDate: null };

    await update.run(
      nextAmount,
      nextCategory,
      nextAccount,
      nextMethod,
      nextStatus,
      card.invoiceMonth,
      card.dueDate,
      tx.id,
      user.dataUserId
    );
    updated += 1;
  }

  revalidateData(CACHE_TAGS.transactions, CACHE_TAGS.cards);
  return NextResponse.json({ ok: true, updated });
}
