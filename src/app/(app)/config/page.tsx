import type { Metadata } from "next";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getFamilyOverview } from "@/lib/family";
import { formatBR } from "@/lib/dates";
import { parseMobileNav } from "@/lib/nav";
import { SettingsClient } from "@/components/settings-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ajustes",
};

export default async function SettingsPage() {
  const user = await requireUser();
  const headerList = await headers();
  const host = headerList.get("host") ?? "localhost:3000";
  const forwarded = headerList.get("x-forwarded-proto");
  const proto = forwarded?.split(",")[0]?.trim() || (host.startsWith("localhost") ? "http" : "https");
  const captureUrl = `${proto}://${host}/api/inbox?token=${user.capture_token}`;

  const db = getDb();
  const [txCount, catCount, accCount] = await Promise.all([
    db
      .prepare("SELECT COUNT(*) AS total FROM transactions WHERE user_id = ?")
      .get<{ total: number }>(user.dataUserId),
    db
      .prepare("SELECT COUNT(*) AS total FROM categories WHERE user_id = ? AND archived = 0")
      .get<{ total: number }>(user.dataUserId),
    db
      .prepare("SELECT COUNT(*) AS total FROM accounts WHERE user_id = ? AND archived = 0")
      .get<{ total: number }>(user.dataUserId),
  ]);
  const counts = {
    transactions: Number(txCount?.total ?? 0),
    categories: Number(catCount?.total ?? 0),
    accounts: Number(accCount?.total ?? 0),
  };
  const family = await getFamilyOverview(user);

  return (
    <SettingsClient
      name={user.name}
      email={user.email}
      avatarUrl={user.avatar_url}
      mobileNav={parseMobileNav(user.mobile_nav)}
      captureUrl={captureUrl}
      counts={counts}
      memberSince={formatBR(user.created_at.slice(0, 10))}
      family={family}
    />
  );
}
