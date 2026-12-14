import { getDb } from "./db";
import { normalizeEmail } from "./validation";
import type { FamilyOverview, SessionUser } from "./types";

export async function acceptFamilyInvite(
  user: SessionUser,
  token: string
): Promise<{ ok: true; ownerName: string } | { ok: false; error: string }> {
  const cleanToken = String(token ?? "").trim().toUpperCase();
  if (!cleanToken) return { ok: false, error: "Informe o código do convite." };

  const db = getDb();
  const invite = await db
    .prepare(
      `SELECT fi.id, fi.owner_id, fi.email, owner.name AS owner_name
       FROM family_invites fi
       JOIN users owner ON owner.id = fi.owner_id
       WHERE fi.token = ?`
    )
    .get<{ id: string; owner_id: string; email: string; owner_name: string }>(cleanToken);

  if (!invite) {
    return { ok: false, error: "Código de convite inválido ou já utilizado." };
  }
  if (normalizeEmail(user.email) !== normalizeEmail(invite.email)) {
    return {
      ok: false,
      error: `Este convite foi feito para ${invite.email}. Entre com esse e-mail para aceitar.`,
    };
  }
  if (user.household_id) {
    if (user.household_id === invite.owner_id) {
      await db.prepare("DELETE FROM family_invites WHERE id = ?").run(invite.id);
      return { ok: true, ownerName: invite.owner_name };
    }
    return { ok: false, error: "Sua conta já participa de outra família." };
  }

  const hasTransactions = await db
    .prepare("SELECT 1 AS ok FROM transactions WHERE user_id = ? LIMIT 1")
    .get(user.authId);
  if (hasTransactions) {
    return {
      ok: false,
      error:
        "Sua conta já tem lançamentos. Para entrar na família, use uma conta nova com este e-mail.",
    };
  }

  await db
    .prepare("UPDATE users SET household_id = ? WHERE id = ?")
    .run(invite.owner_id, user.authId);
  await db.prepare("DELETE FROM family_invites WHERE email = ?").run(normalizeEmail(user.email));

  return { ok: true, ownerName: invite.owner_name };
}

export async function getFamilyOverview(user: SessionUser): Promise<FamilyOverview> {
  const db = getDb();
  const ownerId = user.dataUserId;
  const [owner, members, invites] = await Promise.all([
    db
      .prepare("SELECT id, name, email, avatar_url FROM users WHERE id = ?")
      .get<{ id: string; name: string; email: string; avatar_url: string | null }>(ownerId),
    db
      .prepare(
        `SELECT id, name, email, avatar_url FROM users
         WHERE household_id = ? ORDER BY created_at ASC`
      )
      .all<{ id: string; name: string; email: string; avatar_url: string | null }>(ownerId),
    db
      .prepare(
        `SELECT id, email, token, created_at FROM family_invites
         WHERE owner_id = ? ORDER BY created_at ASC`
      )
      .all<{ id: string; email: string; token: string | null; created_at: string }>(ownerId),
  ]);

  return {
    owner: owner ?? { id: ownerId, name: user.name, email: user.email, avatar_url: user.avatar_url },
    members: members.map((member) => ({ ...member })),
    invites: user.isOwner ? invites.map((invite) => ({ ...invite })) : [],
    isOwner: user.isOwner,
  };
}
