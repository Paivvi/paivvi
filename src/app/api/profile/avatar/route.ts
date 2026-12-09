import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const MAX_AVATAR_LENGTH = 260_000;
const ALLOWED = /^data:image\/(png|jpe?g|webp);base64,[a-z0-9+/=]+$/i;

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const avatar = body?.avatar;

  if (avatar !== null && typeof avatar !== "string") {
    return NextResponse.json({ error: "Imagem inválida." }, { status: 400 });
  }
  if (typeof avatar === "string") {
    if (avatar.length > MAX_AVATAR_LENGTH || !ALLOWED.test(avatar)) {
      return NextResponse.json(
        { error: "Use uma imagem PNG, JPG ou WebP de até 200 KB." },
        { status: 400 }
      );
    }
  }

  await getDb()
    .prepare("UPDATE users SET avatar_url = ? WHERE id = ?")
    .run(avatar === null ? null : avatar, user.authId);

  return NextResponse.json({ ok: true });
}
