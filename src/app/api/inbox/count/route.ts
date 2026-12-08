import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getPendingInboxCount } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  return NextResponse.json({ count: await getPendingInboxCount(user.dataUserId) });
}
