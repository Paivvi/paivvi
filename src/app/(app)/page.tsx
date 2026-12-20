import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getDashboard } from "@/lib/queries";
import { formatBRL } from "@/lib/money";
import { formatBRShort, monthLabel, monthLabelLong } from "@/lib/dates";
import { ACCOUNT_KIND_LABEL } from "@/lib/defaults";
import { PeriodTabs } from "@/components/period-tabs";
import { CategoryDonut, MethodBars, MonthlyChart } from "@/components/charts";
import { Badge, Card, CardHeader, EmptyState, HiddenValue } from "@/components/ui";
import { PrivacyToggle } from "@/components/privacy-toggle";

export const dynamic = "force-dynamic";

function monthInitial(iso: string): string {
  return monthLabel(iso.slice(0, 7)).split("/")[0];
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const data = await getDashboard(user.dataUserId, params.p ?? "mes");
  const firstName = user.name.split(/\s+/)[0] || user.name;
  const visibleBalances = data.balances.filter(({ balance }) => balance !== 0);
  const mainVisibleBalances = visibleBalances.filter(
    ({ account }) => account.include_in_total !== 0
  );
  const excludedVisibleBalances = visibleBalances.filter(
    ({ account }) => account.include_in_total === 0
  );
  const displayBalances = [...mainVisibleBalances, ...excludedVisibleBalances];

  const kpis = [
    {
      label: "Saldo em contas",
      value: data.totalBalance,
      hint: `${mainVisibleBalances.length} conta${mainVisibleBalances.length === 1 ? "" : "s"} do saldo geral`,
      href: "/contas",
      icon: Wallet,
      iconClass: "bg-brand-50 text-brand-600",
      valueClass: "text-slate-900",
    },
    {
      label: "Receitas",
      value: data.totals.receitas,
      hint: data.period.label,
      href: "/receitas",
      icon: TrendingUp,
      iconClass: "bg-brand-50 text-brand-600",
      valueClass: "text-brand-600",
    },
    {
      label: "Despesas",
      value: data.totals.despesas,
      hint: data.period.label,
      href: "/despesas",
      icon: TrendingDown,
      iconClass: "bg-rose-50 text-rose-500",
      valueClass: "text-rose-600",
    },
    {
      label: "Resultado",
      value: data.totals.resultado,
      hint: data.totals.resultado >= 0 ? "sobrou no período" : "faltou no período",
      href: "/lancamentos",
      icon: CircleDollarSign,
      iconClass:
        data.totals.resultado >= 0
          ? "bg-sky-50 text-sky-600"
          : "bg-amber-50 text-amber-600",
      valueClass: data.totals.resultado >= 0 ? "text-slate-900" : "text-rose-600",
    },
  ];

  const maxBalance = Math.max(1, ...visibleBalances.map((item) => Math.abs(item.balance)));
  const hasData =
    data.recent.length > 0 ||
    data.upcoming.length > 0 ||
    data.byCategory.length > 0 ||
    data.monthly.some((month) => month.receitas > 0 || month.despesas > 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
            Painel
          </p>
          <div className="mt-1 flex items-start justify-between gap-3">
            <h1 className="min-w-0 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Olá, {firstName}
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {monthLabelLong(data.period.from.slice(0, 7))} · atualizado com seus lançamentos
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <PeriodTabs current={data.period.key} className="min-w-0 flex-1 [&>a]:flex-1" />
          <PrivacyToggle className="h-9 w-9 shrink-0" />
        </div>
      </div>

      {data.pendingInbox > 0 ? (
        <Link
          href="/captura"
          className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 transition hover:bg-amber-100"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Clock3 className="h-4 w-4" />
          </span>
          <span className="flex-1">
            <strong className="font-semibold">
              {data.pendingInbox} captura{data.pendingInbox === 1 ? "" : "s"}
            </strong>{" "}
            esperando sua confirmação.
          </span>
          <ChevronRight className="h-4 w-4" />
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} href={kpi.href} className="group block">
              <Card className="h-full p-4 transition group-hover:-translate-y-0.5 group-hover:shadow-lg sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                  <span className={`rounded-lg p-2 ${kpi.iconClass}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p
                  className={`mt-2 text-lg font-semibold tracking-tight sm:text-2xl ${kpi.valueClass}`}
                >
                  <HiddenValue value={formatBRL(kpi.value)} />
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">{kpi.hint}</p>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-600">
            <CalendarClock className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-slate-700">Projeção trimestral</p>
            <p className="text-[11px] text-slate-500">
              Receitas e despesas (confirmadas e futuras) do mês atual e dos próximos dois no saldo geral.
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {data.forecast.map((month, index) => {
            const relative = index === 0 ? "Este mês" : index === 1 ? "Próximo mês" : "Em 2 meses";
            const label = month.label.charAt(0).toUpperCase() + month.label.slice(1);
            return (
              <div
                key={month.month}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-800">{label}</p>
                  <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                    {relative}
                  </span>
                </div>
                <dl className="mt-2 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <ArrowUpRight className="h-3.5 w-3.5 text-brand-500" />
                      Receitas previstas
                    </dt>
                    <dd className="font-semibold text-brand-600"><HiddenValue value={formatBRL(month.receitas)} /></dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <ArrowDownRight className="h-3.5 w-3.5 text-rose-500" />
                      Despesas previstas
                    </dt>
                    <dd className="font-semibold text-rose-600"><HiddenValue value={formatBRL(month.despesas)} /></dd>
                  </div>
                </dl>
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200 pt-2 text-xs">
                  <span className="text-slate-500">Balanço do mês</span>
                  <strong className={month.saldo >= 0 ? "text-brand-700" : "text-rose-600"}>
                    <HiddenValue value={formatBRL(month.saldo)} />
                  </strong>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Saldo final previsto</span>
                  <strong className={(month.saldoAcumulado ?? 0) >= 0 ? "text-slate-800" : "text-rose-600"}>
                    <HiddenValue value={formatBRL(month.saldoAcumulado ?? 0)} />
                  </strong>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {!hasData ? (
        <Card>
          <EmptyState
            icon={<Wallet className="h-10 w-10" />}
            title="Seus dados ainda não chegaram aqui"
            description="Rode o script de importação da planilha ou comece adicionando um lançamento manual."
            action={
              <Link
                href="/captura"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-brand-950"
              >
                Adicionar lançamento
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="min-w-0 xl:col-span-2">
              <CardHeader
                title="Fluxo mensal"
                subtitle="Receitas, despesas e saldo mês a mês · saldo geral"
                action={<Badge tone="brand">confirmados</Badge>}
              />
              <div className="min-w-0 overflow-hidden px-2 pb-3 pt-4 sm:px-4">
                <MonthlyChart data={data.monthly} />
              </div>
            </Card>
            <Card className="min-w-0">
              <CardHeader
                title="Gastos por categoria"
                subtitle="Despesas confirmadas no período · saldo geral"
              />
              <div className="min-w-0 overflow-hidden p-5 pt-3">
                <CategoryDonut data={data.byCategory} />
              </div>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="min-w-0 xl:col-span-2">
              <CardHeader
                title="Gastos por forma de pagamento"
                subtitle="Onde o dinheiro está saindo"
              />
              <div className="hide-when-private min-w-0 overflow-hidden p-3 pt-4 sm:p-4">
                <MethodBars data={data.byMethod} />
              </div>
              <div className="show-when-private p-4 pt-2">
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-sm text-slate-500">
                  Valores ocultos no momento.
                </p>
              </div>
            </Card>

            <Card className="min-w-0">
              <CardHeader
                title="Saldos por conta"
                subtitle="Calculado a partir dos lançamentos confirmados"
                action={
                  <Link href="/contas" className="text-xs font-semibold text-brand-700 hover:underline">
                    Gerenciar
                  </Link>
                }
              />
              <ul className="space-y-3 p-5 pt-4">
                {displayBalances.slice(0, 7).map(({ account, balance }) => (
                  <li key={account.id}>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="min-w-0 truncate font-medium text-slate-700">
                        {account.name}
                      </span>
                      <span className={balance < 0 ? "font-semibold text-rose-600" : "font-semibold text-slate-800"}>
                        <HiddenValue value={formatBRL(balance)} />
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${balance < 0 ? "bg-rose-400" : "bg-brand-500"}`}
                          style={{ width: `${Math.max(4, (Math.abs(balance) / maxBalance) * 100)}%` }}
                        />
                      </div>
                      <span className="w-24 text-right text-[10px] text-slate-500">
                        {ACCOUNT_KIND_LABEL[account.kind] ?? account.kind}
                        {account.include_in_total === 0 ? " · fora do saldo" : ""}
                      </span>
                    </div>
                  </li>
                ))}
                {displayBalances.length === 0 ? (
                  <li className="py-4 text-center text-xs text-slate-500">
                    Nenhuma conta com saldo no momento.
                  </li>
                ) : null}
              </ul>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Próximos lançamentos"
                subtitle="Previstos a partir de hoje · saldo geral"
                action={<Badge tone="amber">previstos</Badge>}
              />
              <ul className="divide-y divide-slate-100 px-2 pb-2 pt-2">
                {data.upcoming.map((tx) => (
                  <li key={tx.id} className="flex items-center gap-3 px-3 py-3">
                    <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                      <span className="text-[9px] font-semibold uppercase leading-none">
                        {monthInitial(tx.display_date ?? tx.date)}
                      </span>
                      <span className="text-sm font-bold leading-tight">
                        {(tx.display_date ?? tx.date).slice(8, 10)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {tx.description || tx.category_name || "Lançamento"}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {tx.category_name ?? "Sem categoria"} · {tx.account_name ?? "sem conta"}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-semibold ${
                        tx.type === "receita" ? "text-brand-600" : "text-rose-600"
                      }`}
                    >
                      <HiddenValue value={`${tx.type === "receita" ? "+" : "−"} ${formatBRL(tx.amount_cents)}`} />
                    </span>
                  </li>
                ))}
                {data.upcoming.length === 0 ? (
                  <li className="px-4 py-8 text-center text-xs text-slate-500">
                    Nada previsto por aqui.
                  </li>
                ) : null}
              </ul>
              <div className="px-5 pb-4">
                <Link
                  href="/lancamentos?status=previsto"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                >
                  Ver todos os previstos <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Últimos lançamentos"
                subtitle="Movimentações mais recentes"
                action={
                  <Link
                    href="/lancamentos"
                    className="text-xs font-semibold text-brand-700 hover:underline"
                  >
                    Ver todos
                  </Link>
                }
              />
              <ul className="divide-y divide-slate-100 px-2 pb-2 pt-2">
                {data.recent.map((tx) => (
                  <li key={tx.id} className="flex items-center gap-3 px-3 py-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                      style={{ backgroundColor: tx.category_color ?? "#94a3b8" }}
                    >
                      {(tx.category_name ?? "?").slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {tx.description || tx.category_name || "Lançamento"}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {formatBRShort(tx.display_date ?? tx.date)} · {tx.category_name ?? "Sem categoria"}
                        {tx.status === "previsto" ? " · previsto" : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-semibold ${
                        tx.type === "receita" ? "text-brand-600" : "text-slate-800"
                      }`}
                    >
                      <HiddenValue value={`${tx.type === "receita" ? "+" : "−"} ${formatBRL(tx.amount_cents)}`} />
                    </span>
                  </li>
                ))}
                {data.recent.length === 0 ? (
                  <li className="px-4 py-8 text-center text-xs text-slate-500">
                    Nenhum lançamento confirmado por aqui ainda.
                  </li>
                ) : null}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
