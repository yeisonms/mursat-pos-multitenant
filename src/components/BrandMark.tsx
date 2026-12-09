import { BRAND, BRAND_INITIALS } from "@/config/brand";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  /** Tamaño del isotipo en px. */
  size?: number;
  /** Muestra el nombre del producto al lado del isotipo. */
  showName?: boolean;
  /** Muestra el sello "by {Casa Matriz}" debajo del nombre. */
  showEndorsement?: boolean;
  /** Variante de color del texto. */
  tone?: "light" | "dark";
  className?: string;
}

/**
 * Isotipo + nombre del producto SaaS (Mundo A: login, consola, pie del panel).
 * Usa `BRAND.assets.logoMark` si existe; si no, un isotipo con las iniciales del producto.
 */
export function BrandMark({
  size = 36,
  showName = true,
  showEndorsement = true,
  tone = "dark",
  className,
}: BrandMarkProps) {
  const logo = BRAND.assets.logoMark;

  return (
    <div className={cn("flex items-center gap-2.5 min-w-0", className)}>
      {logo ? (
        <div
          className={cn(
            "rounded-xl flex items-center justify-center shrink-0 overflow-hidden",
            tone === "light"
              ? "bg-white p-1.5 shadow-md"
              : "bg-white border border-slate-200/80 p-1.5 shadow-sm"
          )}
          style={{ width: size, height: size }}
        >
          <img
            src={logo}
            alt={BRAND.productName}
            width={size}
            height={size}
            className="w-full h-full object-contain"
          />
        </div>
      ) : (
        <div
          aria-hidden
          className="rounded-xl flex items-center justify-center font-extrabold text-white shadow-sm shrink-0"
          style={{
            width: size,
            height: size,
            backgroundColor: BRAND.themeColor,
            fontSize: Math.round(size * 0.38),
          }}
        >
          {BRAND_INITIALS}
        </div>
      )}
      {showName && (
        <div className="min-w-0 leading-tight">
          <p
            className={cn(
              "font-extrabold tracking-tight truncate",
              tone === "light" ? "text-white" : "text-slate-900"
            )}
          >
            {BRAND.productName}
          </p>
          {showEndorsement && (
            <p
              className={cn(
                "text-[11px] font-medium truncate",
                tone === "light" ? "text-white/60" : "text-slate-500"
              )}
            >
              by {BRAND.companyName}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Pie discreto "Kaja POS · by MurSat Solutions" para el panel interno. */
export function BrandFooterCredit({ className }: { className?: string }) {
  return (
    <p className={cn("text-[11px] text-muted-foreground/80 truncate", className)}>
      <span className="font-semibold">{BRAND.productName}</span> · by {BRAND.companyName}
    </p>
  );
}
