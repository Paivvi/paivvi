import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { getPendingInbox } from "@/lib/queries";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const pending = await getPendingInbox(user.id);

  return (
    <Shell
      user={{ name: user.name, email: user.email }}
      pendingInbox={pending.length}
    >
      {children}
    </Shell>
  );
}
