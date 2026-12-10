import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getLookups, getPendingInbox } from "@/lib/queries";
import { CaptureClient } from "@/components/capture-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Captura",
};

export default async function CapturePage({
  searchParams,
}: {
  searchParams: Promise<{ rapido?: string | string[]; text?: string | string[] }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const quick =
    params.rapido === "1" ||
    (Array.isArray(params.rapido) && params.rapido.includes("1"));
  const initialText = Array.isArray(params.text)
    ? params.text.join(" ")
    : params.text ?? "";

  const [{ categories, accounts, methods }, inbox] = await Promise.all([
    getLookups(user.dataUserId),
    getPendingInbox(user.dataUserId),
  ]);

  return (
    <CaptureClient
      categories={categories}
      accounts={accounts}
      methods={methods}
      inbox={inbox}
      quick={quick}
      initialText={initialText}
    />
  );
}
