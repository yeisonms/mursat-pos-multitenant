import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldAlert, ArrowLeft, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { evaluateTenantSubscription } from "@/lib/subscription";
import { BRAND } from "@/config/brand";

export function SupportModeBanner() {
  const { isSupportMode, tenant, exitSupportMode } = useAuth();
  const navigate = useNavigate();
  const [exiting, setExiting] = useState(false);

  if (!isSupportMode || !tenant) return null;

  const subEval = evaluateTenantSubscription(tenant);
  const statusPill = subEval.isBlocked
    ? {
        text: `Cliente bloqueado: ${subEval.shortBadge || "Sin acceso"}`,
        className: "bg-red-600/90 text-white",
      }
    : subEval.phase === "grace"
    ? {
        text: `Cliente en gracia: ${subEval.shortBadge || "Pago pendiente"}`,
        className: "bg-amber-500 text-slate-950",
      }
    : null;

  const handleExit = async () => {
    setExiting(true);
    try {
      await exitSupportMode();
      navigate("/superadmin", { replace: true });
    } finally {
      setExiting(false);
    }
  };

  return (
    <div className="bg-slate-950 text-white px-4 py-1.5 text-xs flex items-center justify-between gap-3 border-b border-indigo-500/40 z-50 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600 text-[10px] font-bold uppercase tracking-wider shrink-0">
          <ShieldAlert className="h-3 w-3" />
          Modo Soporte {BRAND.productName}
        </span>
        <span className="text-slate-300 truncate">
          Estás operando dentro del cliente:{" "}
          <strong className="text-white">{tenant.name}</strong>{" "}
          <span className="font-mono text-slate-400">(/t/{tenant.slug})</span>
        </span>
        {statusPill && (
          <span
            className={`hidden md:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${statusPill.className}`}
          >
            {statusPill.text}
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={exiting}
        onClick={handleExit}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors shrink-0"
      >
        {exiting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <ArrowLeft className="h-3.5 w-3.5" />
        )}
        Volver a Consola {BRAND.productName}
      </button>
    </div>
  );
}
