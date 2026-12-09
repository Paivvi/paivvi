import {
  CreditCard,
  LayoutDashboard,
  Plus,
  Repeat2,
  Settings,
  Tags,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Início", icon: LayoutDashboard },
  { href: "/receitas", label: "Receitas", icon: TrendingUp },
  { href: "/despesas", label: "Despesas", icon: TrendingDown },
  { href: "/cartoes", label: "Cartões", icon: CreditCard },
  { href: "/padroes", label: "Contas Recorrentes", shortLabel: "Recorrentes", icon: Repeat2 },
  { href: "/captura", label: "Captura", icon: Plus },
  { href: "/categorias", label: "Categorias", icon: Tags },
  { href: "/contas", label: "Contas", icon: Wallet },
  { href: "/config", label: "Ajustes", icon: Settings },
];

export const DEFAULT_MOBILE_NAV = ["/", "/receitas", "/captura", "/despesas", "/cartoes", "/contas"];

export function parseMobileNav(value: string | null | undefined): string[] {
  if (!value) return DEFAULT_MOBILE_NAV;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_MOBILE_NAV;
    const valid = new Set(NAV_ITEMS.map((item) => item.href));
    const hrefs = parsed.filter((item): item is string => typeof item === "string" && valid.has(item));
    return hrefs.length ? Array.from(new Set(hrefs)) : DEFAULT_MOBILE_NAV;
  } catch {
    return DEFAULT_MOBILE_NAV;
  }
}
