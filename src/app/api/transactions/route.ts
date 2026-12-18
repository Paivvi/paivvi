import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { addMonths, monthEnd } from "@/lib/dates";
import { getTransactions } from "@/lib/queries";
import { insertTransaction, normalizeTxInput } from "@/lib/tx";
import type { TxStatus } from "@/lib/types";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  return NextResponse.json({ transactions: await getTransactions(user.dataUserId) });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const rawInstallments = body.installments;
  const installments =
    typeof rawInstallments === "number"
      ? Math.trunc(rawInstallments)
      : typeof rawInstallments === "string" && rawInstallments.trim() !== ""
        ? Math.trunc(Number(rawInstallments))
        : 1;
  if (!Number.isFinite(installments) || installments < 1 || installments > 24) {
    return NextResponse.json({ error: "Parcelas inválidas (1 a 24)." }, { status: 400 });
  }

  const normalized = await normalizeTxInput(body, user.dataUserId);
  if (!normalized.ok) return NextResponse.json({ error: normalized.error }, { status: 400 });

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

  if (installments > 1) {
    if (normalized.value.type !== "despesa" || !normalized.value.method_id) {
      return NextResponse.json(
        { error: "Parcelamento só é permitido em despesa no cartão." },
        { status: 400 }
      );
    }
    const card = await getDb()
      .prepare(
        "SELECT id FROM payment_methods WHERE id = ? AND user_id = ? AND is_credit_card = 1"
      )
      .get<{ id: string }>(normalized.value.method_id, user.dataUserId);
    if (!card) {
      return NextResponse.json(
        { error: "Parcelamento só é permitido para cartão de crédito." },
        { status: 400 }
      );
    }

    const total = normalized.value.amount_cents;
    const base = Math.floor(total / installments);
    const remainder = total - base * installments; // centavos extras distribuídos nas primeiras parcelas
    const group = crypto.randomUUID();
    const firstDate = normalized.value.date;
    const day = Number(firstDate.slice(8, 10)) || 1;
    const ids: string[] = [];

    for (let i = 0; i < installments; i++) {
      const month = addMonths(firstDate.slice(0, 7), i);
      const lastDay = Number(monthEnd(month).slice(8, 10));
      const clampedDay = Math.min(Math.max(1, day), lastDay);
      const date = `${month}-${String(clampedDay).padStart(2, "0")}`;
      const amountCents = base + (i < remainder ? 1 : 0);
      const status: TxStatus = i === 0 ? normalized.value.status : "previsto";

      const checked = await normalizeTxInput(
        {
          ...normalized.value,
          date,
          amount_cents: amountCents,
          description: `${i + 1}/${installments} ${normalized.value.description}`,
          status,
          source: normalized.value.source ?? "manual",
          external_id: `parcel:${group}:${i + 1}/${installments}`,
        } as unknown as Record<string, unknown>,
        user.dataUserId
      );
      if (!checked.ok) {
        return NextResponse.json({ error: checked.error }, { status: 400 });
      }
      ids.push(await insertTransaction(user.dataUserId, checked.value));
    }

    revalidateData(CACHE_TAGS.transactions, CACHE_TAGS.cards);
    return NextResponse.json({ ok: true, id: ids[0], ids, installments });
  }

  const id = await insertTransaction(user.dataUserId, normalized.value);
  revalidateData(CACHE_TAGS.transactions, CACHE_TAGS.cards);
  return NextResponse.json({ ok: true, id });
}
