"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";

const OPTIONS = [
  { key: "12m", label: "12 meses" },
  { key: "mes", label: "Este mês" },
  { key: "ano", label: "Este ano" },
  { key: "todos", label: "Tudo" },
];

export function PeriodTabs({ current }: { current: string }) {
  return (
    <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
      {OPTIONS.map((option) => (
        <Link
          key={option.key}
          href={`/?p=${option.key}`}
          className={cn(
            "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition",
            current === option.key
              ? "bg-slate-900 text-white"
              : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          )}
        >
          {option.label}
        </Link>
      ))}
    </div>
  );
}
