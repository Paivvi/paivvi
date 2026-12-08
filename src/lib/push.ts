import * as webpush from "web-push";
import type { PushSubscription } from "web-push";
import { getDb } from "./db";

let configured = false;

export function pushConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.VAPID_SUBJECT
  );
}

function configure(): boolean {
  if (!pushConfigured()) return false;
  if (configured) return true;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT as string,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string
  );
  configured = true;
  return true;
}

export interface StoredSubscription {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  last_notified_on: string | null;
}

export async function sendPush(
  subscription: Pick<StoredSubscription, "endpoint" | "p256dh" | "auth">,
  payload: { title: string; body: string; url?: string; tag?: string }
): Promise<void> {
  if (!configure()) throw new Error("Push não configurado.");

  const target: PushSubscription = {
    endpoint: subscription.endpoint,
    keys: { p256dh: subscription.p256dh, auth: subscription.auth },
  };

  await webpush.sendNotification(target, JSON.stringify(payload), {
    TTL: 60 * 60 * 12,
  });
}

export async function markNotified(subscriptionId: string, day: string): Promise<void> {
  await getDb()
    .prepare("UPDATE push_subscriptions SET last_notified_on = ? WHERE id = ?")
    .run(day, subscriptionId);
}

export async function removeSubscription(subscriptionId: string): Promise<void> {
  await getDb().prepare("DELETE FROM push_subscriptions WHERE id = ?").run(subscriptionId);
}
