"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

export const INBOX_CHANGED_EVENT = "paivvi:inbox-changed";

export function notifyInboxChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(INBOX_CHANGED_EVENT));
  }
}

export function InboxBadge({
  initialCount,
  variant = "pill",
  className,
}: {
  initialCount: number;
  variant?: "pill" | "dot";
  className?: string;
}) {
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    setCount(initialCount);
  }, [initialCount]);

  useEffect(() => {
    let active = true;

    async function load() {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const response = await fetch("/api/inbox/count", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json().catch(() => null)) as { count?: number } | null;
        if (active && data && typeof data.count === "number") {
          setCount(Math.max(0, data.count));
        }
      } catch {
        // Mantém o último valor conhecido enquanto estiver sem rede.
      }
    }

    load();
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener("focus", load);
    window.addEventListener(INBOX_CHANGED_EVENT, load);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(load, 60_000);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener(INBOX_CHANGED_EVENT, load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (count <= 0) return null;

  if (variant === "dot") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white",
          className
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        "rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-white",
        className
      )}
      title={`${count} captura${count === 1 ? "" : "s"} pendente${count === 1 ? "" : "s"}`}
    >
      {count}
    </span>
  );
}
