"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Cloud,
  Copy,
  Database,
  Download,
  KeyRound,
  Loader2,
  LogOut,
  Pencil,
  Smartphone,
  UserRound,
} from "lucide-react";
import { Button, Card, CardHeader, Field, Modal } from "@/components/ui";
import { FamilyCard } from "@/components/family-card";
import { NotificationsCard } from "@/components/notifications-card";
import type { FamilyOverview } from "@/lib/types";

export function SettingsClient({
  name,
  email,
  captureUrl,
  counts,
  memberSince,
  family,
}: {
  name: string;
  email: string;
  captureUrl: string;
  counts: { transactions: number; categories: number; accounts: number };
  memberSince: string;
  family: FamilyOverview;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name,
    email,
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  function openEditor() {
    setForm({ name, email, currentPassword: "", newPassword: "", confirmPassword: "" });
    setFormError(null);
    setEditing(true);
  }

  async function saveAccount(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (form.newPassword && form.newPassword !== form.confirmPassword) {
      setFormError("As senhas não conferem.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          currentPassword: form.currentPassword,
          newPassword: form.newPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFormError(data.error ?? "Não foi possível salvar. Tente novamente.");
        return;
      }
      setEditing(false);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 4000);
      router.refresh();
    } catch {
      setFormError("Falha de conexão. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(captureUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      const area = document.createElement("textarea");
      area.value = captureUrl;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  }

  async function testCapture() {
    setTesting(true);
    try {
      const res = await fetch("/api/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Pix enviado de R$ 12,34 para Teste do atalho" }),
      });
      if (res.ok) {
        setTested(true);
        router.refresh();
        window.setTimeout(() => setTested(false), 4000);
      }
    } finally {
      setTesting(false);
    }
  }

  async function logout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
          Preferências
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Ajustes</h1>
        <p className="mt-1 text-sm text-slate-500">Conta, atalho do iPhone, instalação e dados.</p>
      </div>

      <Card>
        <CardHeader title="Sua conta" subtitle="Dados de acesso" action={<UserRound className="h-4 w-4 text-slate-500" />} />
        <div className="grid gap-3 p-5 pt-4 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Nome</p>
            <p className="text-sm font-medium text-slate-800">{name}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">E-mail</p>
            <p className="truncate text-sm font-medium text-slate-800">{email}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Desde</p>
            <p className="text-sm font-medium text-slate-800">{memberSince}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">No banco</p>
            <p className="text-sm font-medium text-slate-800">
              {counts.transactions} lançamentos · {counts.categories} categorias · {counts.accounts} contas
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-5 pb-4 pt-1">
          <Button variant="secondary" size="sm" onClick={openEditor}>
            <Pencil className="h-3.5 w-3.5" /> Editar nome, e-mail ou senha
          </Button>
          {saved ? (
            <span className="text-[11px] font-semibold text-brand-600">Dados atualizados!</span>
          ) : null}
        </div>
        <div className="border-t border-slate-100 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
          <span className="font-semibold text-slate-600">Esqueceu a senha?</span> Na tela de login, use
          “Esqueci minha senha”. O código de recuperação vai para o e-mail cadastrado aqui, então
          mantenha-o válido.
        </div>
      </Card>

      <FamilyCard family={family} viewer={{ name, email }} />

      <NotificationsCard />

      <Card id="atalho">
        <CardHeader
          title="Atalho do iPhone"
          subtitle="Envie o texto de uma notificação ou comprovante em 1 toque"
          action={<Smartphone className="h-4 w-4 text-slate-500" />}
        />
        <div className="space-y-4 p-5 pt-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-800">
            O iOS <strong>não permite</strong> que nenhum app leia as notificações de outros apps.
            Por isso, o caminho é um Atalho: você compartilha ou cola o texto e o app registra.
          </div>

          <div>
            <span className="label">Endereço de captura (mantenha em segredo)</span>
            <div className="flex items-start gap-2">
              <code className="min-w-0 flex-1 break-all rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-[11px] leading-relaxed text-slate-600">
                {captureUrl}
              </code>
              <Button variant="secondary" size="icon" onClick={copy} className="h-10 w-10 shrink-0" aria-label="Copiar">
                {copied ? <Check className="h-4 w-4 text-brand-600" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Quem tiver esse endereço consegue criar capturas na sua conta. Não compartilhe.
            </p>
          </div>

          <ol className="space-y-2 text-xs leading-relaxed text-slate-600">
            <li>
              <strong className="text-slate-800">1.</strong> Abra o app <strong>Atalhos</strong> e crie um atalho novo.
            </li>
            <li>
              <strong className="text-slate-800">2.</strong> Adicione a ação{" "}
              <strong>“Obter conteúdo de URL”</strong> e cole o endereço acima.
            </li>
            <li>
              <strong className="text-slate-800">3.</strong> Em “Mostrar mais”, mude o método para{" "}
              <strong>POST</strong> e o corpo para <strong>Texto</strong>, usando a variável{" "}
              <strong>Entrada do atalho</strong>.
            </li>
            <li>
              <strong className="text-slate-800">4.</strong> No início do atalho, adicione{" "}
              <strong>“Receber entrada de texto”</strong> e ative “Mostrar na Folha de Compartilhamento”.
            </li>
            <li>
              <strong className="text-slate-800">5.</strong> Pronto: compartilhe um texto com o atalho,
              ou use “Tocar atrás” para abrir e colar rapidinho.
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={testCapture} disabled={testing}>
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4 text-brand-600" />}
              Criar captura de teste
            </Button>
            {tested ? (
              <span className="text-xs font-semibold text-brand-600">
                Criada! Abra “Captura” para confirmar.
              </span>
            ) : null}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Instalar como app"
          subtitle="Funciona no iPhone, Android e Windows — sem loja de aplicativos"
          action={<Smartphone className="h-4 w-4 text-slate-500" />}
        />
        <div className="grid gap-3 p-5 pt-4 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-semibold text-slate-800">iPhone / iPad</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Abra no <strong>Safari</strong> → botão Compartilhar →{" "}
              <strong>Adicionar à Tela de Início</strong>.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-semibold text-slate-800">Windows</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Abra no <strong>Edge</strong> ou <strong>Chrome</strong> → ícone de instalar na barra
              de endereço (ou menu → “Instalar aplicativo”).
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Seus dados"
          subtitle="Exportação e backups"
          action={<Database className="h-4 w-4 text-slate-500" />}
        />
        <div className="flex flex-col gap-3 p-5 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-800">Exportar tudo em CSV</p>
            <p className="text-[11px] text-slate-500">
              Abre no Excel / Google Sheets. Bom para backup e para não ficar preso ao app.
            </p>
          </div>
          <a
            href="/api/export"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Baixar CSV
          </a>
        </div>
        <div className="border-t border-slate-100 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
          Os dados ficam no <strong className="text-slate-600">Neon (Postgres)</strong> e o app roda
          na Vercel. O CSV é um backup portátil: guarde uma cópia de vez em quando.
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Publicar de graça"
          subtitle="Para acessar de qualquer lugar"
          action={<Cloud className="h-4 w-4 text-slate-500" />}
        />
        <div className="space-y-2 p-5 pt-4 text-[11px] leading-relaxed text-slate-500">
          <p>
            O Paivvi já está estruturado para <strong className="text-slate-700">Vercel</strong> (site)
            + <strong className="text-slate-700">Neon</strong> (Postgres, login e isolamento por
            usuário). O passo a passo de deploy e das variáveis está no{" "}
            <code className="font-mono">README.md</code>.
          </p>
          <p>
            O plano gratuito é suficiente para uso pessoal. Se o computador ficar desligado, o app
            continua no ar pela Vercel.
          </p>
        </div>
      </Card>

      <Card className="flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-semibold text-slate-800">Sair da conta</p>
          <p className="text-[11px] text-slate-500">Você precisará entrar novamente.</p>
        </div>
        <Button variant="danger" onClick={logout} disabled={loggingOut}>
          {loggingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
          Sair
        </Button>
      </Card>

      <Modal
        open={editing}
        onClose={() => {
          if (!saving) setEditing(false);
        }}
        title="Editar conta"
        description="Confirme sua senha atual para salvar as alterações."
      >
        <form className="space-y-4" noValidate onSubmit={saveAccount}>
          <Field label="Nome">
            <input
              className="input"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Seu nome"
              autoComplete="name"
            />
          </Field>

          <Field label="E-mail" hint="É para este e-mail que vai o código de recuperação de senha.">
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
              placeholder="voce@email.com"
              autoComplete="email"
            />
          </Field>

          <Field label="Senha atual">
            <input
              className="input"
              type="password"
              value={form.currentPassword}
              onChange={(event) =>
                setForm((current) => ({ ...current, currentPassword: event.target.value }))
              }
              placeholder="Sua senha atual"
              autoComplete="current-password"
            />
          </Field>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold text-slate-700">Trocar senha (opcional)</p>
            <div className="mt-2 space-y-3">
              <Field label="Nova senha">
                <input
                  className="input"
                  type="password"
                  value={form.newPassword}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, newPassword: event.target.value }))
                  }
                  placeholder="Mínimo 8 caracteres, com letras e números"
                  autoComplete="new-password"
                />
              </Field>
              <Field label="Confirmar nova senha">
                <input
                  className="input"
                  type="password"
                  value={form.confirmPassword}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, confirmPassword: event.target.value }))
                  }
                  placeholder="Repita a nova senha"
                  autoComplete="new-password"
                />
              </Field>
            </div>
          </div>

          {formError ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {formError}
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Salvar alterações
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
