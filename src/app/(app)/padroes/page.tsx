import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getLookups, getRecurringRules } from "@/lib/queries";
import { RecurringClient } from "@/components/recurring-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contas Recorrentes",
};

export default async function RecurringPage() {
  const user = await requireUser();
  const [rules, { categories, accounts, methods }] = await Promise.all([
    getRecurringRules(user.dataUserId),
    getLookups(user.dataUserId, true),
  ]);

  return (
    <RecurringClient
      rules={rules}
      categories={categories.filter((category) => category.archived === 0)}
      accounts={accounts.filter((account) => account.archived === 0)}
      methods={methods}
    />
  );
}
