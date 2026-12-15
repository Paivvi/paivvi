"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  ImagePlus,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  Pencil,
  Smartphone,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { Button, Card, CardHeader, Field, Modal } from "@/components/ui";
import { FamilyCard } from "@/components/family-card";
import { NotificationsCard } from "@/components/notifications-card";
import { MAX_MOBILE_NAV, NAV_ITEMS } from "@/lib/nav";
import { useDevice } from "@/lib/use-device";
import type { FamilyOverview } from "@/lib/types";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function resizeAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Arquivo de imagem inválido."));
      image.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Não foi possível processar a imagem."));
          return;
        }
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, size, size);
        const scale = Math.max(size / image.width, size / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.84));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SettingsClient({
  name,
  email,
  avatarUrl,
  mobileNav,
  captureUrl,
  counts,
  memberSince,
  family,
}: {
  name: string;
  email: string;
  avatarUrl: string | null;
  mobileNav: string[];
  captureUrl: string;
  counts: { transactions: number; categories: number; accounts: number };
  memberSince: string;
  family: FamilyOverview;
}) {
  const router = useRouter();
  const device = useDevice();
  const fileRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [emailCode, setEmailCode] = useState("");
  const [verificationSent, setVerificationSent] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(avatarUrl);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [mobileOrder, setMobileOrder] = useState<string[]>(
    mobileNav.slice(0, MAX_MOBILE_NAV)
  );
  const [mobileSaving, setMobileSaving] = useState(false);
  const [mobileSaved, setMobileSaved] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [form, setForm] = useState({
    name,
    email,
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  function openEditor() {
    setForm({ name, email, currentPassword: "", newPassword: "", confirmPassword: "" });
    setEmailCode("");
    setVerificationSent(false);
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
    const changingEmail = form.email.trim().toLowerCase() !== email.trim().toLowerCase();
    if (changingEmail && verificationSent && !/^\d{6}$/.test(emailCode)) {
      setFormError("Informe o código de 6 dígitos enviado para o novo e-mail.");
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
          emailCode: changingEmail && verificationSent ? emailCode : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        verificationRequired?: boolean;
      };
      if (!res.ok) {
        setFormError(data.error ?? "Não foi possível salvar. Tente novamente.");
        return;
      }
      if (data.verificationRequired) {
        setVerificationSent(true);
        setFormError(data.error ?? "Código enviado para o novo e-mail.");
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

  async function resendProfileCode() {
    setFormError(null);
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
      if (!res.ok) setFormError(data.error ?? "Não foi possível reenviar o código.");
      else {
        setVerificationSent(true);
        setFormError(data.error ?? "Código reenviado para o novo e-mail.");
      }
    } catch {
      setFormError("Falha de conexão. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  async function chooseAvatar(file: File | undefined) {
    if (!file) return;
    setAvatarError(null);
    if (!file.type.startsWith("image/")) {
      setAvatarError("Escolha um arquivo de imagem.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError("A imagem deve ter até 5 MB.");
      return;
    }

    setAvatarBusy(true);
    try {
      const data = await resizeAvatar(file);
      const res = await fetch("/api/profile/avatar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar: data }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setAvatarError(payload.error ?? "Não foi possível salvar a foto.");
        return;
      }
      setAvatarPreview(data);
      router.refresh();
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : "Falha ao processar a imagem.");
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeAvatar() {
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const res = await fetch("/api/profile/avatar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar: null }),
      });
      if (!res.ok) {
        setAvatarError("Não foi possível remover a foto.");
        return;
      }
      setAvatarPreview(null);
      router.refresh();
    } finally {
      setAvatarBusy(false);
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

  function moveMobile(index: number, direction: -1 | 1) {
    setMobileOrder((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeMobile(href: string) {
    setMobileOrder((current) => (current.length <= 1 ? current : current.filter((item) => item !== href)));
  }

  function addMobile(href: string) {
    setMobileOrder((current) => {
      if (current.includes(href) || current.length >= MAX_MOBILE_NAV) return current;
      return [...current, href];
    });
  }

  async function saveMobileNav() {
    setMobileSaving(true);
    setMobileSaved(false);
    try {
      const res = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile_nav: mobileOrder }),
      });
      if (!res.ok) return;
      setMobileSaved(true);
      window.setTimeout(() => setMobileSaved(false), 4000);
      router.refresh();
    } finally {
      setMobileSaving(false);
    }
  }

  async function logout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  async function deleteAccount(event: React.FormEvent) {
    event.preventDefault();
    setDeleteError(null);
    if (!deletePassword) {
      setDeleteError("Informe sua senha para confirmar.");
      return;
    }
    setDeletingAccount(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error ?? "Não foi possível excluir a conta.");
        return;
      }
      window.location.href = "/login";
    } catch {
      setDeleteError("Falha de conexão. Tente novamente.");
    } finally {
      setDeletingAccount(false);
    }
  }

  const selectedMobile = mobileOrder
    .map((href) => NAV_ITEMS.find((item) => item.href === href))
    .filter((item): item is (typeof NAV_ITEMS)[number] => Boolean(item));
  const availableMobile = NAV_ITEMS.filter((item) => !mobileOrder.includes(item.href));
  const mobileLimitReached = selectedMobile.length >= MAX_MOBILE_NAV;
  const isMobileDevice = device === "android" || device === "ios";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
          Preferências
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Ajustes</h1>
        <p className="mt-1 text-sm text-slate-500">Conta, notificações, instalação e dados.</p>
      </div>

      <Card>
        <CardHeader title="Sua conta" subtitle="Dados de acesso e foto" action={<UserRound className="h-4 w-4 text-slate-500" />} />
        <div className="flex flex-col gap-4 px-5 pt-5 sm:flex-row sm:items-center">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-500 text-lg font-bold text-brand-950">
            {avatarPreview ? (
              <img src={avatarPreview} alt={name} className="h-full w-full object-cover" />
            ) : (
              initials(name) || "P"
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800">Foto do perfil</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
              Aparece no menu e na barra do celular. A imagem é quadrada e fica salva na sua conta.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileRef.current?.click()}
                disabled={avatarBusy}
              >
                {avatarBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                {avatarPreview ? "Trocar foto" : "Adicionar foto"}
              </Button>
              {avatarPreview ? (
                <Button variant="ghost" size="sm" onClick={removeAvatar} disabled={avatarBusy}>
                  <Trash2 className="h-3.5 w-3.5" /> Remover
                </Button>
              ) : null}
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(event) => chooseAvatar(event.target.files?.[0])}
              />
            </div>
            {avatarError ? (
              <p className="mt-2 text-[11px] font-medium text-rose-600">{avatarError}</p>
            ) : null}
          </div>
        </div>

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

      <FamilyCard family={family} viewer={{ name, email, avatarUrl }} />

      <NotificationsCard />

      {isMobileDevice ? (
        <Card id="atalho">
        <CardHeader
          title="Importação de notificações"
          subtitle="Envie o texto de uma notificação ou comprovante em 1 toque"
          action={<BellRing className="h-4 w-4 text-slate-500" />}
        />
        <div className="space-y-4 p-5 pt-4">
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-[11px] leading-relaxed text-sky-800">
            {device === "ios" ? (
              <>
                O iOS <strong>não permite</strong> que nenhum app leia as notificações de outros
                apps. Você pode escolher um dos métodos abaixo para enviar o texto ao Paivvi.
              </>
            ) : device === "android" ? (
              <>
                O Android <strong>também não permite</strong> que um PWA leia notificações de outros
                apps sem permissão. Você pode escolher um dos métodos abaixo para enviar o texto da
                notificação ao endereço.
              </>
            ) : (
              <>
                Nenhum navegador lê notificações de outros apps. No celular, use o{" "}
                <strong>Atalhos</strong> (iPhone) ou um app de automação (Android) para enviar o
                texto ao endereço abaixo. No computador, você também pode colar o texto manualmente
                na aba Captura.
              </>
            )}
            <p className="mt-1.5 font-semibold">Escolha o método que faz mais sentido para você:</p>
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

          {device === "ios" ? (
            <div className="space-y-3">
              <p className="text-[11px] leading-relaxed text-slate-500">
                O endereço de captura é o mesmo para os três métodos. Todos usam corpo{" "}
                <strong>JSON</strong> com a chave <code>text</code>. Toque no ícone de copiar
                acima antes de começar.
              </p>

              <details className="group rounded-xl border border-slate-200 p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Método 1 · Automação de notificação (recomendado)
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      O iPhone pode enviar o texto automaticamente quando chega uma notificação. Se a automação não mostrar o texto, use
                      o Método 3.
                    </p>
                  </div>
                  <svg
                    className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </summary>
                <ol className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                  <li>
                    <strong className="text-slate-800">1.</strong> Abra{" "}
                    <strong>Atalhos → Automação</strong> e toque em <strong>+</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">2.</strong> Escolha{" "}
                    <strong>Quando uma notificação for recebida</strong>. Se essa opção não
                    aparecer, seu iOS não tem esse gatilho — use o Método 3.
                  </li>
                  <li>
                    <strong className="text-slate-800">3.</strong> Selecione os apps do banco (ou{" "}
                    <strong>Qualquer app</strong>) e toque em <strong>Próximo</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">4.</strong> Adicione a ação{" "}
                    <strong>Obter conteúdo de URL</strong>, cole o endereço de captura acima e
                    toque em <strong>Mostrar mais</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">5.</strong> Em <strong>Método</strong>,
                    escolha <strong>POST</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">6.</strong>Em <strong>Adicionar novo campo</strong>,{" "}
                    Toque no <strong>+ verde</strong> em , escolha <strong>Texto</strong> e
                    preencha: <br />
                    <strong>Chave</strong> = <code>text</code> (sem aspas) e{" "} <br />
                    <strong>Texto</strong> = toque em <strong>Selecionar Variável</strong>,
                    e escolha <strong>Notificação</strong>.{" "}
                  </li>
                  <li>
                    <strong className="text-slate-800">7.</strong> Faça um teste
                    recebendo uma notificação e confira em <strong>Captura</strong>.
                  </li>
                </ol>
                <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
                  <strong>Filtros:</strong> você pode filtrar por Título, Subtítulo ou Mensagem para
                  limitar a automação. Cada banco envia o texto de um jeito; se um banco não
                  aparecer, remova o filtro e teste de novo.
                </p>
                <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[10px] leading-relaxed text-slate-500">
                  <strong>Dica:</strong> a automação <strong>Carteira</strong> não recebe o valor
                  do pagamento por aproximação. Para esses casos, use o atalho de captura rápida
                  do Método 2 e digite o valor.
                </p>
              </details>

              <details className="group rounded-xl border border-slate-200 p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Método 2 · Tocar atrás ou Botão de Ação
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      Serve para colar uma notificação rapidinho, sem abrir o app.
                    </p>
                  </div>
                  <svg
                    className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </summary>
                <ol className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                  <li>
                    <strong className="text-slate-800">1.</strong> Abra <strong>Atalhos</strong>,
                    toque em <strong>+</strong> e crie o atalho <strong>“Captura rápida”</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">2.</strong> Adicione a ação{" "}
                    <strong>Pedir entrada de texto</strong> e escreva algo como “Cole a
                    notificação”.
                  </li>
                  <li>
                    <strong className="text-slate-800">3.</strong> Adicione{" "}
                    <strong>Obter conteúdo de URL</strong>, cole o endereço de captura acima e
                    toque em <strong>Mostrar mais</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">4.</strong> Em <strong>Método</strong>,
                    escolha <strong>POST</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">5.</strong>Em <strong>Adicionar novo campo</strong>,{" "}
                    Toque no <strong>+ verde</strong> em , escolha <strong>Texto</strong> e
                    preencha: <br />
                    <strong>Chave</strong> = <code>text</code> (sem aspas) e{" "} <br />
                    <strong>Texto</strong> = toque em <strong>Selecionar Variável</strong> e escolha{" "}
                    <strong>Texto fornecido</strong> (a resposta da ação “Pedir entrada de texto”).
                    Não digite a notificação à mão.
                  </li>
                  <li>
                    <strong className="text-slate-800">6.</strong> Abra{" "}
                    <strong>Ajustes → Acessibilidade → Toque → Tocar atrás</strong> e escolha{" "}
                    <strong>Toque duplo</strong>. Selecione o atalho “Captura rápida”. No iPhone
                    com <strong>Botão de Ação</strong>, escolha o atalho em{" "}
                    <strong>Ajustes → Botão de Ação</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">7.</strong> Copie o texto da notificação,
                    toque duas vezes atrás do iPhone (ou pressione o Botão de Ação), cole e salve.
                  </li>
                </ol>
                <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[10px] leading-relaxed text-slate-500">
                  <strong>Para digitar um valor na hora:</strong> use{" "}
                  <a href="/captura?rapido=1" className="font-semibold text-brand-700 underline">
                    /captura?rapido=1
                  </a>{" "}
                  como atalho na Tela de Início ou em “Abrir URL”. O campo de valor já abre em
                  foco.
                </p>
              </details>

              <details className="group rounded-xl border border-slate-200 p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Método 3 · Compartilhar o texto
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      Funciona em qualquer app que tenha o botão Compartilhar. É o método mais
                      compatível.
                    </p>
                  </div>
                  <svg
                    className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </summary>
                <ol className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                  <li>
                    <strong className="text-slate-800">1.</strong> Abra <strong>Atalhos</strong>{" "}
                    → <strong>+</strong> e dê o nome “Paivvi”.
                  </li>
                  <li>
                    <strong className="text-slate-800">2.</strong> Toque no ícone de ajustes do
                    atalho (ou no topo), ative{" "}
                    <strong>Mostrar na Folha de Compartilhamento</strong> e escolha receber{" "}
                    <strong>Textos</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">3.</strong> Adicione{" "}
                    <strong>Obter conteúdo de URL</strong>, cole o endereço de captura acima e
                    toque em <strong>Mostrar mais</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">4.</strong> Em <strong>Método</strong>,
                    escolha <strong>POST</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">5.</strong>Em <strong>Adicionar novo campo</strong>,{" "}
                    Toque no <strong>+ verde</strong> em , escolha <strong>Texto</strong> e
                    preencha: <br />
                    <strong>Chave</strong> = <code>text</code> (sem aspas) e{" "} <br />
                    <strong>Texto</strong> = toque em <strong>Selecionar Variável</strong> e escolha{" "}
                    <strong>Entrada do atalho</strong>. Não digite a notificação à mão.
                  </li>
                  <li>
                    <strong className="text-slate-800">6.</strong> Faça um teste com um texto e
                    confira em <strong>Captura</strong>. Depois, em qualquer app, toque em{" "}
                    <strong>Compartilhar → Paivvi</strong>.
                  </li>
                </ol>
              </details>
            </div>
          ) : device === "android" ? (
            <div className="space-y-3">
              <details className="group rounded-xl border border-slate-200 p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                  <p className="text-xs font-semibold text-slate-800">
                    Compartilhar direto para o Paivvi (Android)
                  </p>
                  <svg
                    className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </summary>
                <ol className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                  <li>
                    <strong className="text-slate-800">1.</strong> Instale o Paivvi pelo Chrome
                    (menu <strong>⋮ → Instalar app</strong> ou{" "}
                    <strong>Adicionar à tela inicial</strong>).
                  </li>
                  <li>
                    <strong className="text-slate-800">2.</strong> Abra o texto ou a notificação
                    que quer importar e toque em <strong>Compartilhar</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">3.</strong> Escolha <strong>Paivvi</strong>.
                    O texto abre na Captura já interpretado.
                  </li>
                  <li>
                    <strong className="text-slate-800">4.</strong> Confira os dados e toque em{" "}
                    <strong>Salvar</strong>.
                  </li>
                </ol>
              </details>
              <details className="group rounded-xl border border-slate-200 p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                  <p className="text-xs font-semibold text-slate-800">
                    Tasker + AutoNotification (mais automático)
                  </p>
                  <svg
                    className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </summary>
                <ol className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
                  <li>
                    <strong className="text-slate-800">1.</strong> Instale <strong>Tasker</strong> e{" "}
                    <strong>AutoNotification</strong> e permita o acesso às notificações.
                  </li>
                  <li>
                    <strong className="text-slate-800">2.</strong> Crie um perfil{" "}
                    <strong>Evento → UI → Notificação</strong> e escolha os apps do banco.
                  </li>
                  <li>
                    <strong className="text-slate-800">3.</strong> Na tarefa, use{" "}
                    <strong>HTTP POST</strong> para o endereço acima, com corpo{" "}
                    <strong>JSON</strong> <code>{'{"text":"%antext"}'}</code> e cabeçalho{" "}
                    <code>Content-Type: application/json</code>.
                  </li>
                  <li>
                    <strong className="text-slate-800">4.</strong> O texto cai na aba{" "}
                    <strong>Captura</strong> para você revisar e salvar.
                  </li>
                </ol>
              </details>
              <details className="group rounded-xl border border-slate-200 p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                  <p className="text-xs font-semibold text-slate-800">
                    MacroDroid ou HTTP Shortcuts (mais simples)
                  </p>
                  <svg
                    className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </summary>
                <ol className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                  <li>
                    <strong className="text-slate-800">1.</strong> Instale o{" "}
                    <strong>MacroDroid</strong> ou o <strong>HTTP Shortcuts</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">2.</strong> Crie uma requisição{" "}
                    <strong>POST</strong> para o endereço de captura acima.
                  </li>
                  <li>
                    <strong className="text-slate-800">3.</strong> Envie o texto da notificação no
                    corpo da requisição (ex.: <code>{'{"text":"..."}'}</code>).
                  </li>
                  <li>
                    <strong className="text-slate-800">4.</strong> Dispare pelo gatilho de
                    notificação do app ou por um widget na tela inicial.
                  </li>
                  <li>
                    <strong className="text-slate-800">5.</strong> Se o app só fizer GET, use o
                    endereço acima com <code>&amp;text=...</code> no final.
                  </li>
                </ol>
              </details>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-slate-600">
              Abra esta página no celular para configurar o atalho. O endereço e o teste abaixo
              funcionam em qualquer aparelho.
            </p>
          )}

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
      ) : null}

      {isMobileDevice ? (
        <Card>
          <CardHeader
            title="Barra inferior do celular"
            subtitle={`Escolha até ${MAX_MOBILE_NAV} seções e a ordem dos atalhos`}
            action={<Smartphone className="h-4 w-4 text-slate-500" />}
          />
        <div className="space-y-3 p-5 pt-4">
          <div className="space-y-2">
            {selectedMobile.map((item, index) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.href}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  <Icon className="h-4 w-4 shrink-0 text-brand-700" />
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700">
                    {item.label}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveMobile(index, -1)}
                      disabled={index === 0}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 disabled:opacity-30"
                      aria-label={`Mover ${item.label} para cima`}
                    >
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveMobile(index, 1)}
                      disabled={index === selectedMobile.length - 1}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 disabled:opacity-30"
                      aria-label={`Mover ${item.label} para baixo`}
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMobile(item.href)}
                      disabled={selectedMobile.length <= 1}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      aria-label={`Remover ${item.label}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {availableMobile.length > 0 ? (
            <div>
              <p className="text-[11px] font-semibold text-slate-600">Adicionar seção</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {availableMobile.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => addMobile(item.href)}
                      disabled={mobileLimitReached}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
              {mobileLimitReached ? (
                <p className="mt-2 text-[11px] text-amber-700">
                  Limite de {MAX_MOBILE_NAV} seções atingido. Remova uma para adicionar outra.
                </p>
              ) : null}
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                Todas as seções continuam disponíveis no menu do celular.
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={saveMobileNav} disabled={mobileSaving}>
              {mobileSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Salvar barra inferior
            </Button>
            {mobileSaved ? (
              <span className="text-[11px] font-semibold text-brand-600">Barra atualizada!</span>
            ) : null}
            <span className="text-[11px] text-slate-500">
              {selectedMobile.length === 1
                ? `1 de ${MAX_MOBILE_NAV} seção na barra.`
                : `${selectedMobile.length} de ${MAX_MOBILE_NAV} seções na barra.`}
            </span>
          </div>
        </div>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Instalar como app"
          subtitle="No seu dispositivo — sem loja de aplicativos"
          action={<Monitor className="h-4 w-4 text-slate-500" />}
        />
        <div className="grid gap-3 p-5 pt-4 sm:grid-cols-2">
          {device === "ios" || device === "unknown" ? (
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-800">iPhone / iPad</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Abra no <strong>Safari</strong> → botão Compartilhar →{" "}
                <strong>Adicionar à Tela de Início</strong>. Para notificações push, use iOS 16.4+
                com o app instalado.
              </p>
            </div>
          ) : null}
          {device === "android" || device === "unknown" ? (
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-800">Android</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Abra no <strong>Chrome</strong> → menu de três pontos →{" "}
                <strong>Instalar aplicativo</strong> (ou “Adicionar à tela inicial”).
              </p>
            </div>
          ) : null}
          {device === "desktop" || device === "unknown" ? (
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-800">Windows / Mac</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Abra no <strong>Edge</strong> ou <strong>Chrome</strong> → ícone de instalar na
                barra de endereço (ou menu → “Instalar aplicativo”).
              </p>
            </div>
          ) : null}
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
              Abre no Excel / Google Sheets. Bom para backup.
            </p>
          </div>
          <a
            href="/api/export"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Baixar CSV
          </a>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">Sair da conta</p>
            <p className="text-[11px] text-slate-500">Você precisará entrar novamente.</p>
          </div>
          <Button variant="secondary" onClick={logout} disabled={loggingOut}>
            {loggingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
            Sair
          </Button>
        </div>
        <div className="border-t border-slate-100 pt-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-rose-700">Excluir conta</p>
              <p className="text-[11px] text-slate-500">
                Apaga sua conta e seus dados. Essa ação não pode ser desfeita.
              </p>
            </div>
            <Button
              variant="danger"
              onClick={() => {
                setDeletePassword("");
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              <Trash2 className="h-4 w-4" />
              Excluir
            </Button>
          </div>
        </div>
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

          <Field
            label="E-mail"
            hint="É para este e-mail que vão os códigos de recuperação e verificação."
          >
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(event) => {
                setForm((current) => ({ ...current, email: event.target.value }));
                setVerificationSent(false);
                setEmailCode("");
              }}
              placeholder="voce@email.com"
              autoComplete="email"
            />
          </Field>

          {verificationSent ? (
            <Field label="Código enviado para o novo e-mail">
              <input
                className="input font-mono tracking-[0.28em]"
                value={emailCode}
                onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
              />
              <button
                type="button"
                onClick={resendProfileCode}
                disabled={saving}
                className="mt-1 text-[11px] font-semibold text-brand-700 hover:underline disabled:opacity-60"
              >
                Reenviar código
              </button>
            </Field>
          ) : null}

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
              {verificationSent ? "Confirmar código e salvar" : "Salvar alterações"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => {
          if (!deletingAccount) {
            setDeleteOpen(false);
            setDeleteError(null);
          }
        }}
        title="Excluir conta permanentemente"
        description="Confirme sua senha para continuar."
      >
        <form className="space-y-4" onSubmit={deleteAccount}>
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="text-sm font-semibold text-rose-800">Atenção: isso é permanente</p>
                <ul className="mt-2 space-y-1 text-xs leading-relaxed text-rose-800">
                  <li>- Sua conta será apagada e você perderá o acesso imediatamente.</li>
                  <li>- Seus lançamentos, categorias, contas, cartões e capturas serão excluídos.</li>
                  <li>- Essa ação não pode ser desfeita e não há recuperação depois.</li>
                  {family.isOwner ? (
                    <li>
                      - Você é dono da família: se houver membros, a exclusão fica bloqueada. Transfira a
                      titularidade (coroa em Família) ou remova os membros antes.
                    </li>
                  ) : (
                    <li>- Se você faz parte de uma família, sua conta será removida desse compartilhamento.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>

          <Field label="Digite sua senha para confirmar">
            <input
              className="input"
              type="password"
              value={deletePassword}
              onChange={(event) => setDeletePassword(event.target.value)}
              placeholder="Sua senha atual"
              autoComplete="current-password"
              disabled={deletingAccount}
            />
          </Field>

          {deleteError ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              {deleteError}
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setDeleteOpen(false);
                setDeleteError(null);
              }}
              disabled={deletingAccount}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="danger" disabled={deletingAccount}>
              {deletingAccount ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Excluir minha conta
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
