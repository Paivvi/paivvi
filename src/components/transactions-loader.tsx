import { requireUser } from "@/lib/auth";
import { getLookups, getMonthOptions, getTransactionsCompact } from "@/lib/queries";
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
  const active = await getLookups(user.dataUserId);
  const all = await getLookups(user.dataUserId, true);
  const transactions = await getTransactionsCompact(user.dataUserId, all);
  const months = await getMonthOptions(user.dataUserId);

  return (
    <TransactionsClient
      transactions={transactions}
      categories={active.categories}
      accounts={active.accounts}
      methods={active.methods}
      lookupCategories={all.categories}
      lookupAccounts={all.accounts}
      lookupMethods={all.methods}
      months={months}
      initialMonth={fixedType ? monthOf(todayISO()) : ""}
      initialOpen={initialOpen}
      initialStatus={initialStatus}
      fixedType={fixedType}
    />
  );
}
