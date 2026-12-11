import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { monthOf, todayISO } from "@/lib/dates";
import { getCardOverview, getLookups } from "@/lib/queries";
import { CardsClient } from "@/components/cards-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cartões",
};

export default async function CardsPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(params.mes ?? "")
    ? String(params.mes)
    : monthOf(todayISO());
  const [overview, { categories, accounts, methods }] = await Promise.all([
    getCardOverview(user.dataUserId, month),
    getLookups(user.dataUserId),
  ]);

  return (
    <CardsClient
      overview={overview}
      categories={categories}
      accounts={accounts}
      methods={methods}
    />
  );
}
