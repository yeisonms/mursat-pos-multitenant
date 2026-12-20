import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Bell, BellRing, Volume2, VolumeX, ArrowRight, Check } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAudioStore } from "@/hooks/useAudioStore";
import { usePendingTableRequests, useTenantTablesMap } from "@/hooks/useTableOrderRequests";
import { usePendingWaiterCalls, useAttendWaiterCall } from "@/hooks/useWaiterCalls";
import { formatTableTitle } from "@/hooks/useTables";
import { shouldRoleReceiveWaiterCalls } from "@/lib/waiterCalls";
import { Button } from "@/components/ui/button";

const TABLE_REQ_AUDIO_PREFIX = "table-req-";
const WAITER_CALL_AUDIO_PREFIX = "waiter-call-";

/**
 * Escucha globalmente (Realtime + polling cada 5s):
 *  1. Pedidos pendientes enviados desde App Comensal (/bell.mp3).
 *  2. Llamados a mesero (/waiter-call.wav), filtrados según los switches por rol en tenants.settings.
 */
export function TableRequestNotificationListener() {
  const { user, role, tenant, tenantId, isSuperadmin, hasModule } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waiterAudioRef = useRef<HTMLAudioElement | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const notifiedWaiterIdsRef = useRef<Set<string>>(new Set());
  const [isBlocked, setIsBlocked] = useState(false);
  const [isWaiterBlocked, setIsWaiterBlocked] = useState(false);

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

  const shouldListenWaiterCalls =
    shouldListen && shouldRoleReceiveWaiterCalls(role, tenant?.settings, isSuperadmin);

  const { data: pendingRequests = [] } = usePendingTableRequests(shouldListen);
  const { data: pendingWaiterCalls = [] } = usePendingWaiterCalls(shouldListenWaiterCalls);
  const attendWaiterCall = useAttendWaiterCall();
  const { data: tenantTables = [] } = useTenantTablesMap(shouldListen);
  const { silencedIds, silenceOrder } = useAudioStore();

  const tableNameById = new Map(
    tenantTables.map((t) => [t.id, formatTableTitle(t.name)])
  );

  // Al cambiar de negocio, limpiar historial local de toasts emitidos
  useEffect(() => {
    notifiedIdsRef.current.clear();
    notifiedWaiterIdsRef.current.clear();
  }, [tenantId]);

  // Toast una sola vez por cada nuevo pedido pendiente (Realtime o polling)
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

  // Toast una sola vez por cada nuevo llamado a mesero
  useEffect(() => {
    if (!shouldListenWaiterCalls || pendingWaiterCalls.length === 0) return;

    for (const call of pendingWaiterCalls) {
      if (notifiedWaiterIdsRef.current.has(call.id)) continue;
      notifiedWaiterIdsRef.current.add(call.id);

      const tableLabel = tableNameById.get(call.table_id) || "Mesa";

      toast.info(`🙋 ${tableLabel} llama al mesero`, {
        description: `${call.reason}${call.note ? ` · ${call.note}` : ""}`,
        duration: 12000,
        action: {
          label: "Atender",
          onClick: () => {
            attendWaiterCall.mutate(call.id, {
              onSuccess: () => toast.success(`${tableLabel} marcada como atendida`),
              onError: () => toast.error("No se pudo marcar como atendida"),
            });
          },
        },
      });
    }
  }, [shouldListenWaiterCalls, pendingWaiterCalls]);

  const unsilencedRequests = shouldListen
    ? pendingRequests.filter(
        (r) => !silencedIds.includes(`${TABLE_REQ_AUDIO_PREFIX}${r.id}`)
      )
    : [];
  const activeAlarmCount = unsilencedRequests.length;

  const unsilencedWaiterCalls = shouldListenWaiterCalls
    ? pendingWaiterCalls.filter(
        (c) => !silencedIds.includes(`${WAITER_CALL_AUDIO_PREFIX}${c.id}`)
      )
    : [];
  const activeWaiterAlarmCount = unsilencedWaiterCalls.length;

  // Control del audio en bucle /bell.mp3 (pedidos de mesa)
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

  // Control del audio diferenciado /waiter-call.wav (llamados a mesero)
  useEffect(() => {
    const audio = waiterAudioRef.current;
    if (!audio) return;

    if (activeWaiterAlarmCount > 0) {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            setIsWaiterBlocked(false);
          })
          .catch(() => {
            setIsWaiterBlocked(true);
          });
      }
    } else {
      audio.pause();
      audio.currentTime = 0;
      setIsWaiterBlocked(false);
    }
  }, [activeWaiterAlarmCount]);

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

  const handleEnableWaiterAudio = () => {
    const audio = waiterAudioRef.current;
    if (audio && activeWaiterAlarmCount > 0) {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => setIsWaiterBlocked(false))
          .catch(() => setIsWaiterBlocked(true));
      } else {
        setIsWaiterBlocked(false);
      }
    } else {
      setIsWaiterBlocked(false);
    }
  };

  const handleSilenceAll = () => {
    for (const req of pendingRequests) {
      silenceOrder(`${TABLE_REQ_AUDIO_PREFIX}${req.id}`);
    }
  };

  const handleSilenceWaiterCalls = () => {
    for (const call of pendingWaiterCalls) {
      silenceOrder(`${WAITER_CALL_AUDIO_PREFIX}${call.id}`);
    }
  };

  if (!shouldListen) return null;

  const isOnTablesPage = location.pathname.startsWith("/restaurant/tables");
  const firstRequest = pendingRequests[0] ?? null;
  const firstTableLabel = firstRequest
    ? tableNameById.get(firstRequest.table_id) || "Mesa"
    : "";

  const firstWaiterCall = pendingWaiterCalls[0] ?? null;
  const firstWaiterTableLabel = firstWaiterCall
    ? tableNameById.get(firstWaiterCall.table_id) || "Mesa"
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

  const showWaiterCard =
    shouldListenWaiterCalls && pendingWaiterCalls.length > 0;

  return (
    <>
      <audio ref={audioRef} src="/bell.mp3" loop preload="auto" />
      {shouldListenWaiterCalls && (
        <audio ref={waiterAudioRef} src="/waiter-call.wav" loop preload="auto" />
      )}

      {(showFloatingCard || showWaiterCard) && (
        <div className="fixed bottom-4 right-4 z-[9998] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] sm:w-auto">
          {showWaiterCard && firstWaiterCall && (
            <div className="rounded-2xl border-2 border-sky-400 bg-sky-50 text-sky-950 shadow-2xl p-3.5 space-y-2.5 animate-in slide-in-from-bottom-5">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 animate-pulse">
                  <BellRing className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold leading-tight">
                    {pendingWaiterCalls.length === 1
                      ? `${firstWaiterTableLabel} llama al mesero`
                      : `${pendingWaiterCalls.length} mesas llaman al mesero`}
                  </p>
                  <p className="text-xs text-sky-800 mt-0.5">
                    {isWaiterBlocked && activeWaiterAlarmCount > 0
                      ? "El navegador silenció el sonido de llamado."
                      : `${firstWaiterCall.reason}${
                          firstWaiterCall.note ? ` · ${firstWaiterCall.note}` : ""
                        }`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {isWaiterBlocked && activeWaiterAlarmCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="h-8 text-xs gap-1.5 font-semibold"
                    onClick={handleEnableWaiterAudio}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Activar Sonido
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs gap-1.5 bg-sky-600 hover:bg-sky-700 text-white font-semibold flex-1"
                  disabled={attendWaiterCall.isPending}
                  onClick={async () => {
                    try {
                      await attendWaiterCall.mutateAsync(firstWaiterCall.id);
                      toast.success(`${firstWaiterTableLabel} marcada como atendida`);
                    } catch {
                      toast.error("No se pudo marcar como atendida");
                    }
                  }}
                >
                  <Check className="h-3.5 w-3.5" />
                  Atender ya
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1 border-sky-300 bg-white text-sky-900 hover:bg-sky-100"
                  onClick={() => navigate(`/restaurant/tables?mesa=${firstWaiterCall.table_id}`)}
                >
                  Ver mesa
                </Button>
                {activeWaiterAlarmCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs gap-1 border-sky-300 bg-white text-sky-900 hover:bg-sky-100"
                    onClick={handleSilenceWaiterCalls}
                  >
                    <VolumeX className="h-3.5 w-3.5" />
                    Silenciar
                  </Button>
                )}
              </div>
            </div>
          )}

          {showFloatingCard && (
            <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 text-amber-950 shadow-2xl p-3.5 space-y-2.5 animate-in slide-in-from-bottom-5">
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
        </div>
      )}
    </>
  );
}
