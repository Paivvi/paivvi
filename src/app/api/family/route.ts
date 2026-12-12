import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { acceptFamilyInvite } from "@/lib/family";
import { sendFamilyInvite } from "@/lib/mail";
import { isValidEmail, normalizeEmail } from "@/lib/validation";

// O envio passa pelo Apps Script (Gmail), que pode levar alguns segundos.
export const maxDuration = 30;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (!user.isOwner) {
    return NextResponse.json(
      { error: "Só o dono da família pode convidar pessoas." },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const email = normalizeEmail(body?.email);
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
  }
  if (email === normalizeEmail(user.email)) {
    return NextResponse.json({ error: "Você já é o dono desta família." }, { status: 400 });
  }

  const db = getDb();
  const existing = await db
    .prepare("SELECT id, name, household_id FROM users WHERE email = ?")
    .get<{ id: string; name: string; household_id: string | null }>(email);

  if (existing?.household_id === user.dataUserId) {
    return NextResponse.json({ error: "Essa pessoa já participa da família." }, { status: 409 });
  }
  if (existing?.household_id) {
    return NextResponse.json(
      { error: "Essa conta já participa de outra família." },
      { status: 409 }
    );
  }
  if (existing) {
    const hasTransactions = await db
      .prepare("SELECT 1 AS ok FROM transactions WHERE user_id = ? LIMIT 1")
      .get(existing.id);
    if (hasTransactions) {
      return NextResponse.json(
        {
          error:
            "Essa conta já tem lançamentos. Para compartilhar, use uma conta nova com este e-mail.",
        },
        { status: 409 }
      );
    }
  }

  const token = randomBytes(5).toString("hex").toUpperCase();
  await db
    .prepare(
      `INSERT INTO family_invites (id, owner_id, email, token) VALUES (?, ?, ?, ?)
       ON CONFLICT (owner_id, email) DO UPDATE SET token = EXCLUDED.token`
    )
    .run(crypto.randomUUID(), user.dataUserId, email, token);

  const appUrl = (process.env.APP_URL?.trim() || new URL(request.url).origin).replace(/\/+$/, "");
  const mail = await sendFamilyInvite({
    to: email,
    ownerName: user.name,
    code: token,
    appUrl,
  });

  return NextResponse.json({
    ok: true,
    invited: true,
    token,
    email,
    emailSent: mail.sent,
  });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const token = String(body?.token ?? "");
  const result = await acceptFamilyInvite(user, token);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, ownerName: result.ownerName });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const url = new URL(request.url);
  const memberId = url.searchParams.get("memberId");
  const inviteId = url.searchParams.get("inviteId");
  const leave = url.searchParams.get("leave") === "1";
  const db = getDb();

  if (leave) {
    if (user.isOwner) {
      return NextResponse.json(
        { error: "O dono não pode sair da própria família." },
        { status: 400 }
      );
    }
    await db.prepare("UPDATE users SET household_id = NULL WHERE id = ?").run(user.authId);
    return NextResponse.json({ ok: true });
  }

  if (!user.isOwner) {
    return NextResponse.json(
      { error: "Só o dono da família pode remover pessoas." },
      { status: 403 }
    );
  }

  if (memberId) {
    await db
      .prepare("UPDATE users SET household_id = NULL WHERE id = ? AND household_id = ?")
      .run(memberId, user.dataUserId);
    return NextResponse.json({ ok: true });
  }

  if (inviteId) {
    await db
      .prepare("DELETE FROM family_invites WHERE id = ? AND owner_id = ?")
      .run(inviteId, user.dataUserId);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Informe quem remover." }, { status: 400 });
}
