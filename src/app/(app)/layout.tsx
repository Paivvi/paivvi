import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { getShellData } from "@/lib/queries";
import { parseMobileNav } from "@/lib/nav";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const { pendingInbox, dueToday } = await getShellData(user.dataUserId);

  return (
    <Shell
      user={{ name: user.name, email: user.email, avatarUrl: user.avatar_url }}
      pendingInbox={pendingInbox}
      dueToday={dueToday}
      mobileNav={parseMobileNav(user.mobile_nav)}
    >
      {children}
    </Shell>
  );
}
