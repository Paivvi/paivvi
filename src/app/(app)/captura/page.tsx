import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getLookups, getPendingInbox } from "@/lib/queries";
import { CaptureClient } from "@/components/capture-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Captura",
};

export default async function CapturePage() {
  const user = await requireUser();
  const { categories, accounts, methods } = await getLookups(user.dataUserId);
  const inbox = await getPendingInbox(user.dataUserId);

  return (
    <CaptureClient
      categories={categories}
      accounts={accounts}
      methods={methods}
      inbox={inbox}
    />
  );
}
