import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { MAX_MOBILE_NAV, NAV_ITEMS } from "@/lib/nav";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !Array.isArray(body.mobile_nav)) {
    return NextResponse.json({ error: "Seções inválidas." }, { status: 400 });
  }

  const valid = new Set(NAV_ITEMS.map((item) => item.href));
  const hrefs = body.mobile_nav.filter(
    (item): item is string => typeof item === "string" && valid.has(item)
  );
  const unique = Array.from(new Set(hrefs));
  if (unique.length === 0) {
    return NextResponse.json({ error: "Escolha pelo menos uma seção." }, { status: 400 });
  }
  if (unique.length > MAX_MOBILE_NAV) {
    return NextResponse.json(
      { error: `Escolha no máximo ${MAX_MOBILE_NAV} seções para a barra inferior.` },
      { status: 400 }
    );
  }

  await getDb()
    .prepare("UPDATE users SET mobile_nav = ? WHERE id = ?")
    .run(JSON.stringify(unique), user.authId);

  return NextResponse.json({ ok: true });
}
