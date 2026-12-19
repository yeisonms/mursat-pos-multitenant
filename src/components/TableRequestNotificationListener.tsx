import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Bell, Volume2, VolumeX, ArrowRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAudioStore } from "@/hooks/useAudioStore";
import { usePendingTableRequests, useTenantTablesMap } from "@/hooks/useTableOrderRequests";
import { formatTableTitle } from "@/hooks/useTables";
import { Button } from "@/components/ui/button";

const TABLE_REQ_AUDIO_PREFIX = "table-req-";

/**
 * Escucha globalmente (Realtime + polling cada 5s) los pedidos pendientes enviados
 * desde App Comensal (/t/:slug/mesa/:token), reproduce la alarma sonora /bell.mp3 en
 * bucle hasta silenciar o gestionar, y muestra un aviso flotante en cualquier vista.
 */
export function TableRequestNotificationListener() {
  const { user, tenantId, hasModule } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const [isBlocked, setIsBlocked] = useState(false);

  const isPublicRoute =
    location.pathname.startsWith("/home") ||
    location.pathname.startsWith("/menu") ||
    location.pathname.startsWith("/carta") ||
    location.pathname.startsWith("/inicio") ||
    location.pathname.startsWith("/t/") ||
    location.pathname.startsWith("/login/") ||
    location.pathname.startsWith("/auth") ||
    location.pathname.startsWith("/admin-muvendi") ||
    location.pathname.startsWith("/reset-password") ||
    location.pathname.startsWith("/superadmin");

  const shouldListen =
    !!user &&
    !!tenantId &&
    !isPublicRoute &&
    (!hasModule || hasModule("usa_mesas"));

  const { data: pendingRequests = [] } = usePendingTableRequests(shouldListen);
  const { data: tenantTables = [] } = useTenantTablesMap(shouldListen);
  const { silencedIds, silenceOrder } = useAudioStore();

  const tableNameById = new Map(
    tenantTables.map((t) => [t.id, formatTableTitle(t.name)])
  );

  // Al cambiar de negocio, limpiar historial local de toasts emitidos
  useEffect(() => {
    notifiedIdsRef.current.clear();
  }, [tenantId]);

  // Disparar toast una sola vez por cada nuevo pedido pendiente (Realtime o polling)
  useEffect(() => {
    if (!shouldListen || pendingRequests.length === 0) return;

    for (const req of pendingRequests) {
      if (notifiedIdsRef.current.has(req.id)) continue;
      notifiedIdsRef.current.add(req.id);

      const tableLabel = tableNameById.get(req.table_id) || "Mesa";
      const itemsCount = (req.items || []).reduce(
        (sum, it) => sum + Number(it.quantity || 0),
        0
      );

      toast.info(`🍽️ Nuevo pedido en ${tableLabel}`, {
        description: `${itemsCount} producto(s) · $${Number(req.total_amount || 0).toLocaleString("es-CO")}${
          req.diner_name ? ` · ${req.diner_name}` : ""
        }`,
        duration: 12000,
        action: {
          label: "Ver mesa",
          onClick: () => navigate(`/restaurant/tables?mesa=${req.table_id}`),
        },
      });
    }
  }, [shouldListen, pendingRequests, navigate]);

  const unsilencedRequests = shouldListen
    ? pendingRequests.filter(
        (r) => !silencedIds.includes(`${TABLE_REQ_AUDIO_PREFIX}${r.id}`)
      )
    : [];
  const activeAlarmCount = unsilencedRequests.length;

  // Control del audio en bucle /bell.mp3
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (activeAlarmCount > 0) {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            setIsBlocked(false);
          })
          .catch(() => {
            setIsBlocked(true);
          });
      }
    } else {
      audio.pause();
      audio.currentTime = 0;
      setIsBlocked(false);
    }
  }, [activeAlarmCount]);

  const handleEnableAudio = () => {
    const audio = audioRef.current;
    if (audio && activeAlarmCount > 0) {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => setIsBlocked(false))
          .catch(() => setIsBlocked(true));
      } else {
        setIsBlocked(false);
      }
    } else {
      setIsBlocked(false);
    }
  };

  const handleSilenceAll = () => {
    for (const req of pendingRequests) {
      silenceOrder(`${TABLE_REQ_AUDIO_PREFIX}${req.id}`);
    }
  };

  if (!shouldListen) return null;

  const isOnTablesPage = location.pathname.startsWith("/restaurant/tables");
  const firstRequest = pendingRequests[0] ?? null;
  const firstTableLabel = firstRequest
    ? tableNameById.get(firstRequest.table_id) || "Mesa"
    : "";
  const goToTables = () => {
    if (firstRequest) {
      navigate(`/restaurant/tables?mesa=${firstRequest.table_id}`);
    } else {
      navigate("/restaurant/tables");
    }
  };

  const showFloatingCard =
    (pendingRequests.length > 0 && !isOnTablesPage) ||
    (isBlocked && activeAlarmCount > 0);

  return (
    <>
      <audio ref={audioRef} src="/bell.mp3" loop preload="auto" />

      {showFloatingCard && (
        <div className="fixed bottom-4 right-4 z-[9998] max-w-sm w-[calc(100vw-2rem)] sm:w-auto rounded-2xl border-2 border-amber-400 bg-amber-50 text-amber-950 shadow-2xl p-3.5 space-y-2.5 animate-in slide-in-from-bottom-5">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 animate-pulse">
              <Bell className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold leading-tight">
                {pendingRequests.length === 1
                  ? `Pedido pendiente en ${firstTableLabel}`
                  : `${pendingRequests.length} pedidos de App Comensal`}
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                {isBlocked && activeAlarmCount > 0
                  ? "El navegador silenció el timbre automático."
                  : "Confirma o rechaza desde el Mapa de Mesas."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isBlocked && activeAlarmCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                className="h-8 text-xs gap-1.5 font-semibold"
                onClick={handleEnableAudio}
              >
                <Volume2 className="h-3.5 w-3.5" />
                Activar Sonido
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs gap-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold flex-1"
              onClick={goToTables}
            >
              Ir a Mesas
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            {activeAlarmCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1 border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                onClick={handleSilenceAll}
              >
                <VolumeX className="h-3.5 w-3.5" />
                Silenciar
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
