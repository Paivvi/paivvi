"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Button, Card, CardHeader, Field, Modal } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { FamilyOverview } from "@/lib/types";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function Avatar({
  name,
  src,
  className,
  fallbackClassName,
}: {
  name: string;
  src?: string | null;
  className?: string;
  fallbackClassName?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn("h-8 w-8 shrink-0 rounded-full object-cover", className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-600",
        fallbackClassName,
        className
      )}
    >
      {initials(name) || "P"}
    </span>
  );
}

export function FamilyCard({
  family,
  viewer,
}: {
  family: FamilyOverview;
  viewer: { name: string; email: string; avatarUrl?: string | null };
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState<{
    email: string;
    token: string;
    emailSent: boolean;
  } | null>(null);
  const [code, setCode] = useState("");
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState<{ id: string; name: string } | null>(null);
  const [transferPassword, setTransferPassword] = useState("");
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferring, setTransferring] = useState(false);

  // Links de convite (e-mail) chegam como /config?convite=CÓDIGO.
  useEffect(() => {
    const invite = new URLSearchParams(window.location.search).get("convite");
    if (invite?.trim()) setCode(invite.trim().toUpperCase());
  }, []);

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy("invite");
    try {
      const res = await fetch("/api/family", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        token?: string;
        email?: string;
        emailSent?: boolean;
      };
      if (!res.ok || !data.token) {
        setError(data.error ?? "Não foi possível convidar.");
        return;
      }
      const invitedEmail = data.email ?? email;
      setInviteCode({
        email: invitedEmail,
        token: data.token,
        emailSent: Boolean(data.emailSent),
      });
      setEmail("");
      setNotice(
        data.emailSent
          ? `Convite enviado por e-mail para ${invitedEmail}. O código também está abaixo.`
          : "Convite criado, mas o e-mail não pôde ser enviado. Copie o código abaixo e envie para a pessoa."
      );
      router.refresh();
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  async function copyCode(token: string, key: string) {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  }

  async function accept(event: React.FormEvent) {
    event.preventDefault();
    setAcceptError(null);
    setAccepting(true);
    try {
      const res = await fetch("/api/family", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: code }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; ownerName?: string };
      if (!res.ok) {
        setAcceptError(data.error ?? "Não foi possível aceitar o convite.");
        return;
      }
      setCode("");
      setNotice(`Convite aceito! Agora você compartilha os dados de ${data.ownerName ?? "sua família"}.`);
      router.refresh();
    } catch {
      setAcceptError("Falha de conexão. Tente novamente.");
    } finally {
      setAccepting(false);
    }
  }

  async function removeMember(id: string, name: string) {
    if (!window.confirm(`Remover ${name} da família? A conta dela deixa de ver estes dados.`)) {
      return;
    }
    setBusy(id);
    setError(null);
    try {
      const res = await fetch(`/api/family?memberId=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Não foi possível remover.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function cancelInvite(id: string) {
    setBusy(id);
    setError(null);
    try {
      const res = await fetch(`/api/family?inviteId=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Não foi possível cancelar.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function leave() {
    if (!window.confirm("Sair da família? Você deixará de ver os dados compartilhados.")) return;
    setBusy("leave");
    setError(null);
    try {
      const res = await fetch("/api/family?leave=1", { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Não foi possível sair.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function transferOwner(event: React.FormEvent) {
    event.preventDefault();
    if (!transferTarget) return;
    setTransferError(null);
    if (!transferPassword) {
      setTransferError("Informe sua senha para confirmar.");
      return;
    }
    setTransferring(true);
    try {
      const res = await fetch("/api/family", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transfer_owner",
          memberId: transferTarget.id,
          password: transferPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; newOwnerName?: string };
      if (!res.ok) {
        setTransferError(data.error ?? "Não foi possível transferir a titularidade.");
        return;
      }
      setTransferTarget(null);
      setTransferPassword("");
      setNotice(`Titularidade transferida para ${data.newOwnerName ?? "o novo membro"}.`);
      router.refresh();
    } catch {
      setTransferError("Falha de conexão. Tente novamente.");
    } finally {
      setTransferring(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Família"
        subtitle={
          family.isOwner
            ? "Compartilhe os mesmos lançamentos com quem você confia"
            : `Dados compartilhados por ${family.owner.name}`
        }
        action={<Users className="h-4 w-4 text-slate-500" />}
      />

      <div className="space-y-4 p-5 pt-4">
        <ul className="space-y-2">
          <li className="flex items-center gap-3 rounded-xl bg-brand-50 px-3 py-2.5">
            <Avatar
              name={family.owner.name}
              src={family.owner.avatar_url}
              fallbackClassName="bg-brand-500 text-brand-950"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-800">
                {family.owner.name}
              </p>
              <p className="truncate text-[11px] text-slate-500">{family.owner.email}</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-brand-800">
              <Crown className="h-3 w-3" /> Dono
            </span>
          </li>

          {!family.isOwner &&
          !family.members.some((member) => member.email === viewer.email) ? (
            <li className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <Avatar name={viewer.name} src={viewer.avatarUrl} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{viewer.name}</p>
                <p className="truncate text-[11px] text-slate-500">{viewer.email}</p>
              </div>
              <span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-slate-500">
                Você
              </span>
            </li>
          ) : null}

          {family.members.map((member) => (
            <li key={member.id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <Avatar name={member.name} src={member.avatar_url} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{member.name}</p>
                <p className="truncate text-[11px] text-slate-500">{member.email}</p>
              </div>
              {family.isOwner ? (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Tornar ${member.name} dono da família`}
                    className="h-9 w-9 gap-1.5 px-0 text-amber-600 hover:bg-amber-50 sm:w-auto sm:px-2.5"
                    onClick={() => {
                      setTransferError(null);
                      setTransferPassword("");
                      setTransferTarget({ id: member.id, name: member.name });
                    }}
                    disabled={busy === member.id || transferring}
                    title="Tornar dono da família"
                  >
                    <Crown className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">Tornar Dono</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remover ${member.name}`}
                    className="text-rose-500 hover:bg-rose-50"
                    onClick={() => removeMember(member.id, member.name)}
                    disabled={busy === member.id || transferring}
                  >
                    {busy === member.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <X className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>

        {family.isOwner ? (
          <>
            {family.invites.length > 0 ? (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Convites pendentes
                </p>
                <ul className="mt-2 space-y-1.5">
                  {family.invites.map((invite) => (
                    <li
                      key={invite.id}
                      className="flex items-center gap-2 rounded-lg border border-dashed border-slate-200 px-3 py-2"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs text-slate-600">{invite.email}</p>
                        {invite.token ? (
                          <p className="font-mono text-[10px] font-semibold tracking-wider text-brand-700">
                            {invite.token}
                          </p>
                        ) : (
                          <p className="text-[10px] text-amber-700">Recrie este convite</p>
                        )}
                      </div>
                      {invite.token ? (
                        <button
                          type="button"
                          onClick={() => copyCode(invite.token as string, invite.id)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-brand-700"
                          aria-label={`Copiar código de ${invite.email}`}
                        >
                          {copied === invite.id ? (
                            <Check className="h-3.5 w-3.5 text-brand-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => cancelInvite(invite.id)}
                        disabled={busy === invite.id}
                        className="text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <form onSubmit={invite} className="flex gap-2">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  className="input pl-9"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="E-mail da esposa, familiar..."
                  autoComplete="email"
                  required
                />
              </div>
              <Button type="submit" disabled={busy === "invite" || !email.trim()} className="shrink-0">
                {busy === "invite" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                Convidar
              </Button>
            </form>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Enviamos o convite por e-mail com o link e o código. A pessoa deve entrar com este
              mesmo e-mail e confirmar em{" "}
              <strong className="text-slate-600">Ajustes → Família → Recebeu um convite?</strong> O
              código é secreto: só quem receber consegue entrar. Depois, os dados passam a ser
              compartilhados nos dois sentidos.
            </p>

            {inviteCode ? (
              <div className="rounded-xl border border-brand-200 bg-brand-50 p-3">
                <p className="text-[11px] font-semibold text-brand-800">
                  Código do convite para {inviteCode.email}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <code className="min-w-0 flex-1 rounded-lg bg-white px-3 py-2 font-mono text-base font-bold tracking-[0.2em] text-brand-900">
                    {inviteCode.token}
                  </code>
                  <Button
                    variant="secondary"
                    size="icon"
                    className="h-9 w-9 shrink-0"
                    onClick={() => copyCode(inviteCode.token, "new")}
                    aria-label="Copiar código do convite"
                  >
                    {copied === "new" ? (
                      <Check className="h-4 w-4 text-brand-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                <p className="mt-1.5 text-[10px] text-brand-800">
                  {inviteCode.emailSent
                    ? "Também enviamos este código para o e-mail do convite. O código não aparece para mais ninguém."
                    : "Envie por WhatsApp, SMS ou e-mail. O código não aparece para mais ninguém."}
                </p>
              </div>
            ) : null}
          </>
        ) : (
          <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-relaxed text-slate-500">
              Você vê e edita os mesmos lançamentos do dono da família.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={leave}
              disabled={busy === "leave"}
              className="shrink-0"
            >
              {busy === "leave" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              Sair da família
            </Button>
          </div>
        )}

        {family.isOwner ? (
          <div className="border-t border-slate-100 pt-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <KeyRound className="h-3.5 w-3.5" /> Recebeu um convite?
            </p>
            <form onSubmit={accept} className="mt-2 flex gap-2">
              <input
                className="input min-w-0 flex-1 font-mono uppercase tracking-widest"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="CÓDIGO DO CONVITE"
                autoComplete="off"
                maxLength={32}
                required
              />
              <Button type="submit" variant="secondary" disabled={accepting || !code.trim()}>
                {accepting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Aceitar
              </Button>
            </form>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Use o código que o dono da família enviou. A conta precisa ter o mesmo e-mail do
              convite e ainda não pode ter lançamentos.
            </p>
            {acceptError ? (
              <div className="mt-2 rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
                {acceptError}
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        ) : null}
        {notice ? (
          <div className="rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">
            {notice}
          </div>
        ) : null}
      </div>

      <Modal
        open={Boolean(transferTarget)}
        onClose={() => {
          if (!transferring) {
            setTransferTarget(null);
            setTransferPassword("");
            setTransferError(null);
          }
        }}
        title="Transferir dono da família"
        description="Confirme sua senha para continuar."
      >
        <form className="space-y-4" onSubmit={transferOwner}>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="text-sm font-semibold text-amber-900">Atenção: mudança importante</p>
                <ul className="mt-2 space-y-1 text-xs leading-relaxed text-amber-900">
                  <li>
                    - <strong>{transferTarget?.name}</strong> passará a ser o dono da família.
                  </li>
                  <li>- Você deixará de ser dono e passará a ser membro.</li>
                  <li>- Os dados compartilhados (lançamentos, contas, categorias etc.) continuarão com a família.</li>
                  <li>- Depois da transferência, esta tela será atualizada e você perderá as ações exclusivas de dono.</li>
                </ul>
              </div>
            </div>
          </div>

          <Field label="Digite sua senha para confirmar">
            <input
              className="input"
              type="password"
              value={transferPassword}
              onChange={(event) => setTransferPassword(event.target.value)}
              placeholder="Sua senha atual"
              autoComplete="current-password"
              disabled={transferring}
            />
          </Field>

          {transferError ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {transferError}
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setTransferTarget(null);
                setTransferPassword("");
                setTransferError(null);
              }}
              disabled={transferring}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={transferring || !transferTarget}>
              {transferring ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crown className="h-4 w-4" />}
              Confirmar transferência
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
