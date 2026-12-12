import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Entrar",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ convite?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const raw = Array.isArray(params.convite) ? params.convite[0] : params.convite;
  const invite = String(raw ?? "").trim().toUpperCase();

  if (user) {
    redirect(invite ? `/config?convite=${encodeURIComponent(invite)}` : "/");
  }

  return <AuthForm initialInvite={invite || undefined} />;
}
