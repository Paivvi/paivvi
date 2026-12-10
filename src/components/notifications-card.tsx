"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellOff,
  CheckCircle2,
  Loader2,
  Send,
  Smartphone,
} from "lucide-react";
import { Badge, Button, Card, CardHeader } from "@/components/ui";
import { useDevice } from "@/lib/use-device";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const modes = ["standalone", "fullscreen", "minimal-ui"];
  if (modes.some((mode) => window.matchMedia?.(`(display-mode: ${mode})`).matches)) {
    return true;
  }
  return Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

type PushStatus =
  | "checking"
  | "install"
  | "unsupported"
  | "blocked"
  | "off"
  | "on";

export function NotificationsCard() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const device = useDevice();
  const [supported, setSupported] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (typeof window === "undefined") return;

    const ok =
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(ok);
    setPermission("Notification" in window ? Notification.permission : "default");
    setStandalone(isStandaloneMode());

    if (!ok) {
      setChecking(false);
      return;
    }

    try {
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg?.active) {
        const ready = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 5000)),
        ]);
        reg = ready ?? reg;
      }
      if (reg) {
        setRegistration(reg);
        const subscription = await reg.pushManager.getSubscription();
        setSubscribed(Boolean(subscription));
      }
    } catch {
      // Mantém o último estado conhecido; a próxima verificação tenta de novo.
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refresh();

    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refresh]);

  const iosNeedsInstall = device === "ios" && !standalone;

  const status = useMemo<PushStatus>(() => {
    if (checking) return "checking";
    if (subscribed) return "on";
    if (iosNeedsInstall) return "install";
    if (!supported) return "unsupported";
    if (permission === "denied") return "blocked";
    return "off";
  }, [checking, iosNeedsInstall, supported, subscribed, permission]);

  async function enable() {
    setError(null);
    setMessage(null);
    if (!publicKey) {
      setError("Avisos ainda não configurados no servidor.");
      return;
    }
    if (!("Notification" in window)) {
      setError(
        "Este navegador não expõe notificações. No iPhone, abra o Paivvi pelo ícone da Tela de Início."
      );
      return;
    }
    if (!("serviceWorker" in navigator)) {
      setError("Este navegador não oferece service worker.");
      return;
    }
    if (typeof Notification.requestPermission !== "function") {
      setError("Este navegador não permite solicitar permissão de notificação.");
      return;
    }

    setBusy(true);
    try {
      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);
      if (permissionResult !== "granted") {
        setError(
          permissionResult === "denied"
            ? "Permissão bloqueada. Abra os Ajustes do aparelho, permita as notificações do Paivvi e volte aqui."
            : "Permissão de notificação não concedida."
        );
        return;
      }

      if (!("PushManager" in window)) {
        setError(
          "A permissão foi concedida, mas este navegador ainda não liberou o PushManager. No iPhone, remova o ícone antigo e adicione o Paivvi novamente à Tela de Início pelo Safari (iOS 16.4 ou mais recente)."
        );
        return;
      }

      let reg = registration;
      if (!reg?.active) {
        await navigator.serviceWorker.register("/sw.js").catch(() => undefined);
        reg = await navigator.serviceWorker.ready;
        setRegistration(reg);
      }

      const existing = await reg.pushManager.getSubscription();
      const subscription =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!existing) await subscription.unsubscribe().catch(() => undefined);
        setError(data.error ?? "Não foi possível ativar os avisos.");
        return;
      }

      setSubscribed(true);
      setMessage("Avisos ativados neste aparelho.");
    } catch {
      setError(
        device === "ios"
          ? "Não foi possível ativar. Confirme que o Paivvi foi aberto pelo ícone da Tela de Início (iOS 16.4 ou mais recente)."
          : "Não foi possível ativar os avisos neste navegador."
      );
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const reg =
        registration ??
        (await navigator.serviceWorker.getRegistration().catch(() => undefined)) ??
        null;
      const subscription = reg ? await reg.pushManager.getSubscription() : null;
      if (subscription) {
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "unsubscribe", endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe().catch(() => undefined);
      } else {
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "unsubscribe" }),
        });
      }
      setSubscribed(false);
      setMessage("Avisos desativados neste aparelho.");
    } catch {
      setError("Não foi possível desativar.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível enviar o aviso de teste.");
        return;
      }
      setMessage(
        "Aviso de teste enviado. Se ele não aparecer, confira as notificações do Paivvi nos Ajustes do aparelho."
      );
    } catch {
      setError("Falha de conexão ao enviar o teste.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Avisos de contas"
        subtitle="Um lembrete por dia, só quando houver conta prevista para hoje"
        action={<Bell className="h-4 w-4 text-slate-500" />}
      />
      <div className="space-y-4 p-5 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          {status === "checking" ? (
            <Badge tone="slate">
              <Loader2 className="h-3 w-3 animate-spin" /> Verificando…
            </Badge>
          ) : status === "on" ? (
            <Badge tone="brand">
              <CheckCircle2 className="h-3 w-3" /> Ativo neste aparelho
            </Badge>
          ) : status === "install" ? (
            <Badge tone="amber">Falta instalar na Tela de Início</Badge>
          ) : status === "blocked" ? (
            <Badge tone="rose">Permissão bloqueada</Badge>
          ) : status === "unsupported" ? (
            <Badge tone="amber">Este navegador não envia avisos</Badge>
          ) : (
            <Badge tone="slate">Desativado</Badge>
          )}
          {device === "ios" && standalone && status !== "on" ? (
            <Badge tone="sky">App instalado</Badge>
          ) : null}
        </div>

        <p className="text-[11px] leading-relaxed text-slate-500">
          O servidor verifica uma vez por dia se existe alguma despesa <strong>prevista</strong> com
          vencimento naquele dia. Se houver, envia <strong>uma única notificação</strong> com a
          quantidade e o total — nunca uma por lançamento.
        </p>

        {status === "install" ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-[11px] leading-relaxed text-amber-900">
            <p className="flex items-center gap-1.5 font-semibold">
              <Smartphone className="h-3.5 w-3.5" /> No iPhone, os avisos só funcionam no app
              instalado
            </p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>Abra o Paivvi no <strong>Safari</strong>.</li>
              <li>
                Toque em <strong>Compartilhar</strong> →{" "}
                <strong>Adicionar à Tela de Início</strong>.
              </li>
              <li>Feche o Safari e abra o Paivvi pelo ícone novo da Tela de Início.</li>
              <li>Volte em Ajustes → Avisos de contas e toque em “Ativar avisos”.</li>
            </ol>
            <p className="mt-1.5">
              Requer iOS 16.4 ou mais recente. É uma limitação do iPhone: notificações push não
              funcionam na aba normal do Safari. Se você já adicionou à Tela de Início e esta
              mensagem continua, remova o ícone antigo e adicione novamente pelo Safari — o iOS
              guarda a configuração de instalação antiga.
            </p>
            <details className="mt-2 text-[10px] text-amber-800/80">
              <summary className="cursor-pointer font-semibold">Ver diagnóstico do aparelho</summary>
              <ul className="mt-1.5 space-y-0.5">
                <li>Modo instalado reconhecido: {standalone ? "sim" : "não"}</li>
                <li>
                  navigator.standalone:{" "}
                  {typeof window !== "undefined"
                    ? String(
                        (navigator as Navigator & { standalone?: boolean }).standalone ?? false
                      )
                    : "—"}
                </li>
                <li>PushManager: {"PushManager" in window ? "disponível" : "indisponível"}</li>
                <li>Notification: {"Notification" in window ? "disponível" : "indisponível"}</li>
                <li>Permissão: {permission}</li>
              </ul>
            </details>
          </div>
        ) : null}

        {status === "unsupported" ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-600">
            {device === "ios" ? (
              <>
                Este iPhone não liberou as notificações push para o app. Confirme que o iOS está
                atualizado (16.4 ou mais recente) e que o Paivvi foi aberto pelo ícone da Tela de
                Início.
              </>
            ) : (
              <>
                Este navegador não oferece notificações push. No computador, use Edge ou Chrome
                atualizados. O aviso dentro do app continua funcionando.
              </>
            )}
          </div>
        ) : null}

        {status === "blocked" ? (
          <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2.5 text-[11px] leading-relaxed text-rose-700">
            As notificações do Paivvi estão bloqueadas. Abra os <strong>Ajustes do aparelho</strong>{" "}
            → <strong>Notificações</strong> → <strong>Paivvi</strong> e permita os avisos. Depois
            volte e toque em “Verificar novamente”.
          </div>
        ) : null}

        {status === "checking" ? null : (
          <div className="flex flex-wrap items-center gap-2">
            {status === "on" ? (
              <>
                <Button variant="secondary" onClick={disable} disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellOff className="h-4 w-4" />}
                  Desativar avisos
                </Button>
                <Button variant="ghost" onClick={sendTest} disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Enviar aviso de teste
                </Button>
              </>
            ) : status === "off" ? (
              <Button onClick={enable} disabled={busy || !publicKey}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
                Ativar avisos
              </Button>
            ) : status === "blocked" || status === "unsupported" ? (
              <Button variant="secondary" onClick={() => void refresh()} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Verificar novamente
              </Button>
            ) : status === "install" ? (
              <>
                <Button variant="secondary" onClick={() => void refresh()} disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Já instalei, verificar
                </Button>
                <Button onClick={() => void enable()} disabled={busy || !publicKey}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
                  Tentar ativar mesmo assim
                </Button>
              </>
            ) : null}

            {!publicKey ? (
              <span className="text-[11px] text-amber-700">
                Falta configurar as chaves de notificação na Vercel.
              </span>
            ) : null}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
          <p className="flex items-center gap-1.5 font-semibold text-slate-700">
            <Smartphone className="h-3.5 w-3.5" /> Para receber com o app fechado
          </p>
          <p className="mt-1">
            No iPhone, adicione o Paivvi à Tela de Início e ative os avisos por lá. No Windows,
            instale como app no Edge ou Chrome. O navegador precisa permitir notificações.
          </p>
        </div>

        {message ? (
          <div className="rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">
            {message}
          </div>
        ) : null}
        {error ? (
          <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
            {error}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
