import type { Metadata } from "next";
import { TransactionsLoader } from "@/components/transactions-loader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Despesas",
};

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; status?: string }>;
}) {
  const params = await searchParams;

  return (
    <TransactionsLoader
      fixedType="despesa"
      initialOpen={params.new === "1"}
      initialStatus={params.status === "previsto" ? "previsto" : ""}
    />
  );
}
