import {
  Briefcase,
  Car,
  CreditCard,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  PiggyBank,
  Plane,
  Shield,
  ShoppingCart,
  Smartphone,
  Tag,
  Utensils,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";

export const CATEGORY_ICONS: Array<{
  id: string;
  label: string;
  icon: LucideIcon;
}> = [
  { id: "tag", label: "Etiqueta", icon: Tag },
  { id: "shopping-cart", label: "Compras", icon: ShoppingCart },
  { id: "utensils", label: "Alimentação", icon: Utensils },
  { id: "car", label: "Transportes", icon: Car },
  { id: "home", label: "Casa", icon: Home },
  { id: "zap", label: "Energia", icon: Zap },
  { id: "wifi", label: "Internet", icon: Wifi },
  { id: "smartphone", label: "Telemóvel", icon: Smartphone },
  { id: "heart-pulse", label: "Saúde", icon: HeartPulse },
  { id: "credit-card", label: "Cartão", icon: CreditCard },
  { id: "plane", label: "Viagens", icon: Plane },
  { id: "gamepad-2", label: "Lazer", icon: Gamepad2 },
  { id: "graduation-cap", label: "Educação", icon: GraduationCap },
  { id: "briefcase", label: "Trabalho", icon: Briefcase },
  { id: "piggy-bank", label: "Poupança", icon: PiggyBank },
  { id: "shield", label: "Seguros", icon: Shield },
  { id: "gift", label: "Presentes", icon: Gift },
];

export function DynamicIcon({
  name,
  className,
}: {
  name: string | null | undefined;
  className?: string;
}) {
  switch (name) {
    case "shopping-cart":
      return <ShoppingCart className={className} />;
    case "utensils":
      return <Utensils className={className} />;
    case "car":
      return <Car className={className} />;
    case "home":
      return <Home className={className} />;
    case "zap":
      return <Zap className={className} />;
    case "wifi":
      return <Wifi className={className} />;
    case "smartphone":
      return <Smartphone className={className} />;
    case "heart-pulse":
      return <HeartPulse className={className} />;
    case "credit-card":
      return <CreditCard className={className} />;
    case "plane":
      return <Plane className={className} />;
    case "gamepad-2":
      return <Gamepad2 className={className} />;
    case "graduation-cap":
      return <GraduationCap className={className} />;
    case "briefcase":
      return <Briefcase className={className} />;
    case "piggy-bank":
      return <PiggyBank className={className} />;
    case "shield":
      return <Shield className={className} />;
    case "gift":
      return <Gift className={className} />;
    case "tag":
    default:
      return <Tag className={className} />;
  }
}
