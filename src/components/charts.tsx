"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBRL, formatCompactBRL } from "@/lib/money";
import { HiddenValue } from "@/components/ui";
import type { MonthTotals } from "@/lib/types";

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid #e2e8f0",
  fontSize: 12,
  boxShadow: "0 8px 24px -12px rgba(15,23,42,.3)",
};

export function MonthlyChart({ data }: { data: MonthTotals[] }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart data={data} margin={{ top: 12, right: 8, left: 0, bottom: 0 }} barGap={4}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 11, fill: "#64748b" }}
          interval="preserveStartEnd"
        />
        <YAxis
          tickFormatter={(value) => formatCompactBRL(Number(value))}
          tickLine={false}
          axisLine={false}
          width={70}
          tick={{ fontSize: 10, fill: "#94a3b8" }}
        />
        <Tooltip
          formatter={(value) => formatBRL(Number(value))}
          contentStyle={tooltipStyle}
          cursor={{ fill: "rgba(148,163,184,.12)" }}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
        <Bar dataKey="receitas" name="Receitas" fill="#56C4C8" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey="despesas" name="Despesas" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Line
          type="monotone"
          dataKey="saldo"
          name="Saldo"
          stroke="#0ea5e9"
          strokeWidth={2}
          dot={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function CategoryDonut({
  data,
}: {
  data: Array<{ id: string; name: string; color: string; total: number }>;
}) {
  const items = useMemo(() => {
    const sorted = [...data].sort((a, b) => b.total - a.total);
    if (sorted.length <= 7) return sorted;
    const top = sorted.slice(0, 6);
    const rest = sorted.slice(6).reduce(
      (acc, item) => {
        acc.total += item.total;
        return acc;
      },
      { id: "demais", name: "Demais categorias", color: "#94a3b8", total: 0 }
    );
    return [...top, rest];
  }, [data]);

  const total = items.reduce((acc, item) => acc + item.total, 0);

  if (!items.length) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-slate-500">
        Sem despesas no período.
      </div>
    );
  }

  return (
    <div>
      <div className="relative">
        <ResponsiveContainer width="100%" height={210}>
          <PieChart>
            <Pie
              data={items}
              dataKey="total"
              nameKey="name"
              innerRadius="64%"
              outerRadius="92%"
              paddingAngle={2}
              stroke="none"
            >
              {items.map((item) => (
                <Cell key={item.id} fill={item.color} />
              ))}
            </Pie>
            <Tooltip formatter={(value) => formatBRL(Number(value))} contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] uppercase tracking-wide text-slate-500">Total</span>
          <span className="text-sm font-semibold text-slate-800"><HiddenValue value={formatBRL(total)} /></span>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="min-w-0 flex-1 truncate text-slate-600">{item.name}</span>
            <span className="font-medium text-slate-800"><HiddenValue value={formatBRL(item.total)} /></span>
            <span className="w-10 text-right text-slate-500">
              <HiddenValue value={<>{total ? Math.round((item.total / total) * 100) : 0}%</>} placeholder="**%" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MethodBars({ data }: { data: Array<{ name: string; total: number }> }) {
  if (!data.length) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-slate-500">
        Sem despesas no período.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={Math.max(200, data.length * 40)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="name"
          width={112}
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 11, fill: "#475569" }}
        />
        <Tooltip
          formatter={(value) => formatBRL(Number(value))}
          contentStyle={tooltipStyle}
          cursor={{ fill: "rgba(148,163,184,.12)" }}
        />
        <Bar dataKey="total" fill="#56C4C8" radius={[0, 6, 6, 0]} barSize={14} />
      </BarChart>
    </ResponsiveContainer>
  );
}
