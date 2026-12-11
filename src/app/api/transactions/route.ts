import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CACHE_TAGS, revalidateData } from "@/lib/cache";
import { getTransactions } from "@/lib/queries";
import { insertTransaction, normalizeTxInput } from "@/lib/tx";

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

  const normalized = await normalizeTxInput(body, user.dataUserId);
  if (!normalized.ok) return NextResponse.json({ error: normalized.error }, { status: 400 });

  if (!normalized.value.description) {
    return NextResponse.json({ error: "Informe a descrição." }, { status: 400 });
  }
  if (!normalized.value.account_id) {
    return NextResponse.json({ error: "Escolha a conta." }, { status: 400 });
  }
  if (normalized.value.type === "despesa" && !normalized.value.method_id) {
    return NextResponse.json({ error: "Escolha a forma de pagamento." }, { status: 400 });
  }

  const id = await insertTransaction(user.dataUserId, normalized.value);
  revalidateData(CACHE_TAGS.transactions, CACHE_TAGS.cards);
  return NextResponse.json({ ok: true, id });
}
