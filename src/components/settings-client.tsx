"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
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
import { NAV_ITEMS } from "@/lib/nav";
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
  const [avatarPreview, setAvatarPreview] = useState<string | null>(avatarUrl);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [mobileOrder, setMobileOrder] = useState<string[]>(mobileNav);
  const [mobileSaving, setMobileSaving] = useState(false);
  const [mobileSaved, setMobileSaved] = useState(false);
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
    setMobileOrder((current) => (current.includes(href) ? current : [...current, href]));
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

  const selectedMobile = mobileOrder
    .map((href) => NAV_ITEMS.find((item) => item.href === href))
    .filter((item): item is (typeof NAV_ITEMS)[number] => Boolean(item));
  const availableMobile = NAV_ITEMS.filter((item) => !mobileOrder.includes(item.href));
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

      <FamilyCard family={family} viewer={{ name, email }} />

      <NotificationsCard />

      {isMobileDevice ? (
        <Card>
          <CardHeader
            title="Barra inferior do celular"
            subtitle="Escolha as seções e a ordem dos atalhos"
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
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-brand-300 hover:bg-brand-50"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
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
                ? "1 seção na barra."
                : `${selectedMobile.length} seções na barra.`}
            </span>
          </div>
        </div>
        </Card>
      ) : null}

      {isMobileDevice ? (
        <Card id="atalho">
        <CardHeader
          title="Importação de notificações"
          subtitle="Envie o texto de uma notificação ou comprovante em 1 toque"
          action={<BellRing className="h-4 w-4 text-slate-500" />}
        />
        <div className="space-y-4 p-5 pt-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-800">
            {device === "ios" ? (
              <>
                O iOS <strong>não permite</strong> que nenhum app leia as notificações de outros
                apps. O caminho confiável é um Atalho: você compartilha o texto (ou usa “Tocar
                atrás”) e o Paivvi registra a captura para revisar.
              </>
            ) : device === "android" ? (
              <>
                O Android <strong>também não permite</strong> que um PWA leia notificações de outros
                apps sem permissão. Use Tasker + AutoNotification, MacroDroid ou HTTP Shortcuts
                para enviar o texto da notificação ao endereço abaixo.
              </>
            ) : (
              <>
                Nenhum navegador lê notificações de outros apps. No celular, use o{" "}
                <strong>Atalhos</strong> (iPhone) ou um app de automação (Android) para enviar o
                texto ao endereço abaixo. No computador, você também pode colar o texto manualmente
                na aba Captura.
              </>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-700">O que dá e o que não dá para automatizar</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                <strong>Pix, compras, transferências e boletos:</strong> funcionam bem pelo texto da
                notificação ou do comprovante; o app já tenta preencher valor, tipo e descrição.
              </li>
              <li>
                <strong>Pagamento por aproximação (Apple Pay / Google Wallet):</strong> a automação
                “Carteira” do iPhone só sabe que o cartão foi usado; a Apple não entrega valor nem
                estabelecimento. Nesse caso, use a Captura rápida e digite o valor.
              </li>
              <li>
                <strong>100% automático:</strong> só com a automação “Quando uma notificação for
                recebida”, quando o seu iOS oferecer. Ela pode pedir confirmação e nem sempre entrega
                o texto completo; Compartilhar ou “Tocar atrás” continua sendo o plano B.
              </li>
            </ul>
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
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-semibold text-slate-800">
                  Método 1 · Compartilhar o texto (recomendado)
                </p>
                <ol className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
                  <li>
                    <strong className="text-slate-800">1.</strong> Abra <strong>Atalhos</strong> →{" "}
                    <strong>+</strong> e dê o nome “Paivvi”.
                  </li>
                  <li>
                    <strong className="text-slate-800">2.</strong> No topo do atalho (ou no ícone de
                    ajustes), ative <strong>Mostrar na Folha de Compartilhamento</strong> e escolha
                    receber <strong>Textos</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">3.</strong> Adicione{" "}
                    <strong>“Obter conteúdo de URL”</strong>, cole o endereço acima e toque em{" "}
                    <strong>Mostrar mais</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">4.</strong> Método: <strong>POST</strong>.
                    Corpo da solicitação: <strong>Texto</strong>. No campo de texto, selecione a
                    variável <strong>Entrada do atalho</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">5.</strong> Teste rodando o atalho com um
                    texto e confira em <strong>Captura</strong>. Depois, em qualquer app, use
                    Compartilhar → Paivvi.
                  </li>
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-semibold text-slate-800">
                  Método 2 · Tocar atrás ou Botão de Ação
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Para colar uma notificação rapidinho, crie um atalho “Captura rápida” com{" "}
                  <strong>“Pedir entrada de texto”</strong> e depois o mesmo <strong>POST</strong>,
                  usando a variável <strong>Texto fornecido</strong>. Em{" "}
                  <strong>Ajustes → Acessibilidade → Toque → Tocar atrás → Toque duplo</strong> (ou
                  no Botão de Ação), escolha esse atalho. Copie o texto, toque duas vezes atrás do
                  iPhone e cole.
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Para digitar um valor na hora, use{" "}
                  <a
                    href="/captura?rapido=1"
                    className="font-semibold text-brand-700 underline"
                  >
                    /captura?rapido=1
                  </a>{" "}
                  como atalho na Tela de Início ou em “Abrir URL”. O campo de valor já fica em foco.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-semibold text-slate-800">
                  Método 3 · Automação de notificação (opcional)
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Se o seu iOS tiver{" "}
                  <strong>Automação → Quando uma notificação for recebida</strong>, escolha os apps
                  do banco e use o mesmo <strong>POST</strong> com o conteúdo da notificação. Pode
                  ser preciso confirmar a execução e alguns apps escondem o texto; se não funcionar
                  bem, volte para o Método 1.
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Para pagamento por aproximação, a automação <strong>Carteira</strong> não recebe o
                  valor. Use-a só para abrir{" "}
                  <a href="/captura?rapido=1" className="font-semibold text-brand-700 underline">
                    /captura?rapido=1
                  </a>{" "}
                  assim que o cartão for usado; você digita o valor e salva.
                </p>
              </div>
            </div>
          ) : device === "android" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-semibold text-slate-800">
                  Compartilhar direto para o Paivvi (Android)
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Com o Paivvi instalado, toque em <strong>Compartilhar</strong> em qualquer texto ou
                  notificação e escolha <strong>Paivvi</strong>. O texto abre na Captura já
                  interpretado, pronto para revisar.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-semibold text-slate-800">
                  Tasker + AutoNotification (mais automático)
                </p>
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
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-semibold text-slate-800">
                  MacroDroid ou HTTP Shortcuts (mais simples)
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Crie uma requisição <strong>POST</strong> com o texto da notificação e dispare
                  pelo gatilho de notificação do app ou por um widget na tela inicial. Se o app só
                  fizer GET, use o endereço acima com <code>&amp;text=...</code> no final.
                </p>
              </div>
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
