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
  const balances = await getBalances(user.dataUserId);
  const { methods } = await getLookups(user.dataUserId);

  return <AccountsClient balances={balances} methods={methods} />;
}
