import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, getPool } from "@/lib/db";
import { acceptFamilyInvite } from "@/lib/family";
import { sendFamilyInvite } from "@/lib/mail";
import { verifyPassword } from "@/lib/password";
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
  const action = String(body?.action ?? "accept");

  if (action === "transfer_owner") {
    if (!user.isOwner) {
      return NextResponse.json({ error: "Só o dono da família pode transferir a titularidade." }, { status: 403 });
    }

    const memberId = String(body?.memberId ?? "");
    const password = String(body?.password ?? "");
    if (!memberId) return NextResponse.json({ error: "Selecione um membro." }, { status: 400 });
    if (!password) return NextResponse.json({ error: "Informe sua senha para confirmar." }, { status: 400 });
    if (!verifyPassword(password, user.password_hash)) {
      return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
    }
    if (memberId === user.authId) {
      return NextResponse.json({ error: "Você já é o dono da família." }, { status: 400 });
    }

    const oldOwnerId = user.dataUserId;
    const newOwnerId = memberId;
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const memberRes = await client.query(
        "SELECT id, name FROM users WHERE id = $1 AND household_id = $2 FOR UPDATE",
        [newOwnerId, oldOwnerId]
      );
      const member = memberRes.rows[0] as { id: string; name: string } | undefined;
      if (!member) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Membro n�o encontrado nesta fam�lia." }, { status: 404 });
      }

      // Move dados compartilhados para o novo dono (tabelas usam user_id = dono da fam�lia).
      const tables = [
        "accounts",
        "payment_methods",
        "categories",
        "transactions",
        "recurring_rules",
        "inbox",
        "card_payments",
      ];
      for (const table of tables) {
        await client.query(`UPDATE ${table} SET user_id = $1 WHERE user_id = $2`, [newOwnerId, oldOwnerId]);
      }
      await client.query("UPDATE family_invites SET owner_id = $1 WHERE owner_id = $2", [newOwnerId, oldOwnerId]);
      await client.query("UPDATE users SET household_id = $1 WHERE household_id = $2 AND id <> $1", [newOwnerId, oldOwnerId]);
      // Antigo dono vira membro do novo dono.
      await client.query("UPDATE users SET household_id = $1 WHERE id = $2", [newOwnerId, oldOwnerId]);
      // Novo dono n�o aponta household para si.
      await client.query("UPDATE users SET household_id = NULL WHERE id = $1", [newOwnerId]);
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, newOwnerName: member.name });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

  }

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
