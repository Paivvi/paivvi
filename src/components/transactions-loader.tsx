import { requireUser } from "@/lib/auth";
import { getTransactionsPageData } from "@/lib/queries";
import { monthOf, todayISO } from "@/lib/dates";
import { TransactionsClient } from "@/components/transactions-client";
import type { TxType } from "@/lib/types";

export async function TransactionsLoader({
  fixedType,
  initialOpen = false,
  initialStatus = "",
}: {
  fixedType?: TxType;
  initialOpen?: boolean;
  initialStatus?: string;
}) {
  const user = await requireUser();
  const { lookups, transactions, months } = await getTransactionsPageData(user.dataUserId);
  const active = {
    categories: lookups.categories.filter((item) => item.archived === 0),
    accounts: lookups.accounts.filter((item) => item.archived === 0),
    methods: lookups.methods.filter((item) => item.archived === 0),
  };

  return (
    <TransactionsClient
      transactions={transactions}
      categories={active.categories}
      accounts={active.accounts}
      methods={active.methods}
      lookupCategories={lookups.categories}
      lookupAccounts={lookups.accounts}
      lookupMethods={lookups.methods}
      months={months}
      initialMonth={fixedType ? monthOf(todayISO()) : ""}
      initialOpen={initialOpen}
      initialStatus={initialStatus}
      fixedType={fixedType}
    />
  );
}
