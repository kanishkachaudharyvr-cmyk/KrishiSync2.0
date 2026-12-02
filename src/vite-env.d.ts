/// <reference types="vite/client" />

declare module "lucide-react" {
  import type { FC, SVGProps } from "react";
  export type LucideProps = SVGProps<SVGSVGElement> & {
    size?: string | number;
    strokeWidth?: string | number;
    absoluteStrokeWidth?: boolean;
  };
  export type LucideIcon = FC<LucideProps>;
  export const Activity: LucideIcon;
  export const ArrowForward: LucideIcon;
  export const ArrowRight: LucideIcon;
  export const Banknote: LucideIcon;
  export const BarChart3: LucideIcon;
  export const Camera: LucideIcon;
  export const Check: LucideIcon;
  export const CheckCircle2: LucideIcon;
  export const ChevronDown: LucideIcon;
  export const Clock: LucideIcon;
  export const CloudRain: LucideIcon;
  export const CloudSun: LucideIcon;
  export const Droplets: LucideIcon;
  export const Languages: LucideIcon;
  export const Leaf: LucideIcon;
  export const Loader2: LucideIcon;
  export const MapPin: LucideIcon;
  export const Mic: LucideIcon;
  export const Minus: LucideIcon;
  export const PackageCheck: LucideIcon;
  export const Play: LucideIcon;
  export const Plus: LucideIcon;
  export const RefreshCw: LucideIcon;
  export const Route: LucideIcon;
  export const ScanLine: LucideIcon;
  export const Search: LucideIcon;
  export const Send: LucideIcon;
  export const Settings: LucideIcon;
  export const ShieldCheck: LucideIcon;
  export const ShoppingBasket: LucideIcon;
  export const Sparkles: LucideIcon;
  export const Sprout: LucideIcon;
  export const Square: LucideIcon;
  export const Trash2: LucideIcon;
  export const TrendingUp: LucideIcon;
  export const Truck: LucideIcon;
  export const UserRound: LucideIcon;
  export const Volume2: LucideIcon;
  export const Wallet: LucideIcon;
  export const X: LucideIcon;
}
