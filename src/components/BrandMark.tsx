import { BRAND, BRAND_INITIALS } from "@/config/brand";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  /** Tamaño del isotipo en px (o altura aproximada para variant="full"). */
  size?: number;
  /** "mark" muestra isotipo + texto; "full" muestra el logotipo horizontal completo con eslogan. */
  variant?: "mark" | "full";
  /** Muestra el nombre del producto al lado del isotipo (cuando variant="mark"). */
  showName?: boolean;
  /** Muestra el eslogan debajo del nombre (cuando variant="mark"). */
  showEndorsement?: boolean;
  /** "light" para fondos oscuros; "dark" para fondos claros. */
  tone?: "light" | "dark";
  className?: string;
}

/**
 * Identidad visual oficial de Muvendi (Mundo A: login, consola SaaS, pie del panel).
 */
export function BrandMark({
  size = 36,
  variant = "mark",
  showName = true,
  showEndorsement = true,
  tone = "dark",
  className,
}: BrandMarkProps) {
  const logo = BRAND.assets.logoMark;
  const fullLogo = BRAND.assets.logoFull;

  if (variant === "full" && fullLogo) {
    return (
      <div
        className={cn(
          "inline-flex items-center shrink-0",
          tone === "light" &&
            (size >= 64
              ? "bg-white rounded-2xl px-7 py-4 shadow-xl"
              : "bg-white rounded-2xl px-5 py-3 shadow-lg"),
          className
        )}
      >
        <img
          src={fullLogo}
          alt={`${BRAND.productName} — ${BRAND.tagline}`}
          className="w-auto object-contain"
          style={{ height: size }}
        />
      </div>
    );
  }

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
                tone === "light" ? "text-white/70" : "text-slate-500"
              )}
            >
              {BRAND.tagline}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Pie discreto "Muvendi · Vende fácil. Controla todo" para el panel interno. */
export function BrandFooterCredit({ className }: { className?: string }) {
  return (
    <p className={cn("text-[11px] text-muted-foreground/80 truncate", className)}>
      <span className="font-semibold">{BRAND.productName}</span> · {BRAND.tagline}
    </p>
  );
}
