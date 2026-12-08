"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2, Smartphone } from "lucide-react";
import { Badge, Button, Card, CardHeader } from "@/components/ui";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export function NotificationsCard() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const [supported, setSupported] = useState(true);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(ok);
    if (!ok) return;
    setPermission(Notification.permission);

    navigator.serviceWorker
      .getRegistration()
      .then(async (reg) => {
        if (!reg) return;
        setRegistration(reg);
        const subscription = await reg.pushManager.getSubscription();
        setSubscribed(Boolean(subscription));
      })
      .catch(() => undefined);
  }, []);

  async function enable() {
    setError(null);
    setMessage(null);
    if (!publicKey) {
      setError("Avisos ainda não configurados no servidor.");
      return;
    }

    setBusy(true);
    try {
      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);
      if (permissionResult !== "granted") {
        setError("Permissão de notificação não concedida.");
        return;
      }

      let reg = registration;
      if (!reg) {
        reg = await navigator.serviceWorker.register("/sw.js");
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
      setError("Não foi possível ativar. No iPhone, instale o app na Tela de Início primeiro.");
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

  return (
    <Card>
      <CardHeader
        title="Avisos de contas"
        subtitle="Um lembrete por dia, só quando houver conta prevista para hoje"
        action={<Bell className="h-4 w-4 text-slate-500" />}
      />
      <div className="space-y-4 p-5 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={subscribed ? "brand" : "slate"}>
            {subscribed ? "Ativo neste aparelho" : "Desativado"}
          </Badge>
          {!supported ? <Badge tone="amber">Navegador sem suporte</Badge> : null}
          {permission === "denied" ? <Badge tone="rose">Permissão bloqueada</Badge> : null}
        </div>

        <p className="text-[11px] leading-relaxed text-slate-500">
          O servidor verifica uma vez por dia se existe alguma despesa <strong>prevista</strong> com
          vencimento naquele dia. Se houver, envia <strong>uma única notificação</strong> com a
          quantidade e o total — nunca uma por lançamento.
        </p>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
          <p className="flex items-center gap-1.5 font-semibold text-slate-700">
            <Smartphone className="h-3.5 w-3.5" /> Para receber com o app fechado
          </p>
          <p className="mt-1">
            No iPhone, adicione o Paivvi à Tela de Início e ative os avisos por lá. No Windows,
            instale como app no Edge ou Chrome. O navegador precisa permitir notificações.
          </p>
        </div>

        {supported ? (
          <div className="flex flex-wrap items-center gap-2">
            {subscribed ? (
              <Button variant="secondary" onClick={disable} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellOff className="h-4 w-4" />}
                Desativar avisos
              </Button>
            ) : (
              <Button onClick={enable} disabled={busy || !publicKey}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
                Ativar avisos
              </Button>
            )}
            {!publicKey ? (
              <span className="text-[11px] text-amber-700">
                Falta configurar as chaves de notificação na Vercel.
              </span>
            ) : null}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">
            Este navegador não oferece notificações push. O aviso dentro do app continua funcionando.
          </p>
        )}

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
