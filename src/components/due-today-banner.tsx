"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, ChevronRight, X } from "lucide-react";
import { todayISO } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import type { DueToday } from "@/lib/types";

const STORAGE_KEY = "paivvi_due_dismissed";

export function DueTodayBanner({ dueToday }: { dueToday: DueToday }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (dueToday.count <= 0) return;
    const today = todayISO();
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === today) return;
    } catch {
      // localStorage pode estar bloqueado; mostra mesmo assim.
    }
    setVisible(true);
  }, [dueToday.count]);

  function dismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, todayISO());
    } catch {
      // ignora
    }
  }

  if (!visible) return null;

  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      <Link href="/despesas" className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <BellRing className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <strong className="block font-semibold">
            {dueToday.count === 1
              ? "Você tem 1 conta para pagar hoje"
              : `Você tem ${dueToday.count} contas para pagar hoje`}
          </strong>
          <span className="block text-[11px] text-amber-700">
            Total de {formatBRL(dueToday.total)} · veja em Despesas
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0" />
      </Link>
      <button
        type="button"
        onClick={dismiss}
        className="rounded-lg p-1.5 text-amber-700 transition hover:bg-amber-100"
        aria-label="Fechar aviso de hoje"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
