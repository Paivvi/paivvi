import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getBalances, getLookups } from "@/lib/queries";
import { AccountsClient } from "@/components/accounts-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contas",
};

export default async function AccountsPage() {
  const user = await requireUser();
  const [balances, { methods }] = await Promise.all([
    getBalances(user.dataUserId),
    getLookups(user.dataUserId),
  ]);

  return <AccountsClient balances={balances} methods={methods} />;
}
