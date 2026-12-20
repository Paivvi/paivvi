"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { PRIVACY_EVENT, PRIVACY_KEY } from "@/components/ui";
import { cn } from "@/lib/cn";

export function PrivacyToggle({ className }: { className?: string }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const sync = () => {
      try {
        const saved = window.localStorage.getItem(PRIVACY_KEY) === "1";
        document.documentElement.classList.toggle("hide-values", saved);
        document.body.classList.toggle("hide-values", saved);
        setHidden(saved);
      } catch {
        const on = document.documentElement.classList.contains("hide-values");
        setHidden(on);
      }
    };
    sync();
    window.addEventListener(PRIVACY_EVENT, sync);
    return () => window.removeEventListener(PRIVACY_EVENT, sync);
  }, []);

  function toggle() {
    const next = !document.documentElement.classList.contains("hide-values");
    try {
      window.localStorage.setItem(PRIVACY_KEY, next ? "1" : "0");
    } catch {
      // ignora
    }
    document.documentElement.classList.toggle("hide-values", next);
    document.body.classList.toggle("hide-values", next);
    setHidden(next);
    window.dispatchEvent(new Event(PRIVACY_EVENT));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-50 hover:text-slate-700",
        className
      )}
      aria-label={hidden ? "Mostrar valores" : "Ocultar valores"}
      title={hidden ? "Mostrar valores" : "Ocultar valores"}
      aria-pressed={hidden}
    >
      {hidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
    </button>
  );
}
