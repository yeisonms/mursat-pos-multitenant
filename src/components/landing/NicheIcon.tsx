import {
  Coffee,
  Flame,
  Gift,
  IceCreamCone,
  PawPrint,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  UtensilsCrossed,
  Wine,
  Wrench,
} from "lucide-react";
import type { NicheIconKey } from "@/data/industries";

interface NicheIconProps {
  iconKey: NicheIconKey;
  className?: string;
}

export function NicheIcon({ iconKey, className = "h-4 w-4" }: NicheIconProps) {
  switch (iconKey) {
    case "sparkles":
      return <Sparkles className={className} />;
    case "shopping-basket":
      return <ShoppingBasket className={className} />;
    case "wrench":
      return <Wrench className={className} />;
    case "gift":
      return <Gift className={className} />;
    case "shirt":
      return <Shirt className={className} />;
    case "smartphone":
      return <Smartphone className={className} />;
    case "wine":
      return <Wine className={className} />;
    case "paw-print":
      return <PawPrint className={className} />;
    case "utensils":
      return <UtensilsCrossed className={className} />;
    case "flame":
      return <Flame className={className} />;
    case "ice-cream":
      return <IceCreamCone className={className} />;
    case "coffee":
      return <Coffee className={className} />;
  }
}
