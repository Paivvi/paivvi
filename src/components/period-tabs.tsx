"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";

const OPTIONS = [
  { key: "mes", label: "Este mês" },
  { key: "12m", label: "12 meses" },
  { key: "ano", label: "Este ano" },
  { key: "todos", label: "Tudo" },
];

export function PeriodTabs({ current }: { current: string }) {
  return (
    <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-brand-100 bg-white p-1 shadow-sm">
      {OPTIONS.map((option) => (
        <Link
          key={option.key}
          href={`/?p=${option.key}`}
          className={cn(
            "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition",
            current === option.key
              ? "bg-brand-500 text-brand-950"
              : "text-slate-500 hover:bg-brand-50 hover:text-brand-800"
          )}
        >
          {option.label}
        </Link>
      ))}
    </div>
  );
}
