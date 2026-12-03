import {
  LayoutDashboard,
  ArrowLeftRight,
  Tags,
  Target,
  FileUp,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  icon: LucideIcon;
  isFinancialPage: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    mobileLabel: "Início",
    icon: LayoutDashboard,
    isFinancialPage: true,
  },
  {
    href: "/transacoes",
    label: "Transações",
    mobileLabel: "Transações",
    icon: ArrowLeftRight,
    isFinancialPage: true,
  },
  {
    href: "/categorias",
    label: "Categorias",
    mobileLabel: "Categorias",
    icon: Tags,
    isFinancialPage: true,
  },
  {
    href: "/metas",
    label: "Metas",
    mobileLabel: "Metas",
    icon: Target,
    isFinancialPage: true,
  },
  {
    href: "/importacao",
    label: "Importação CSV",
    mobileLabel: "Importar",
    icon: FileUp,
    isFinancialPage: false,
  },
  {
    href: "/configuracoes",
    label: "Configurações",
    mobileLabel: "Config.",
    icon: Settings,
    isFinancialPage: false,
  },
];

export const FINANCIAL_ROUTES = new Set(
  NAV_ITEMS.filter((item) => item.isFinancialPage).map((item) => item.href)
);
