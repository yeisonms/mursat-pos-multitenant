import { useEffect, useState, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useOrders } from "@/hooks/useOrders";
import { useAudioStore } from "@/hooks/useAudioStore";

export function AudioAlertProvider({ children }: { children: React.ReactNode }) {
    const [isBlocked, setIsBlocked] = useState(false);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const location = useLocation();
    const queryClient = useQueryClient();
    const { user, tenantId } = useAuth();

    // Disable audio & order polling on public storefronts, login pages, password reset, superadmin, or when no active tenant
    const isNonPosRoute =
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
    const shouldSkipAudio = isNonPosRoute || !user || !tenantId;

    // Bind strictly to the global React Query state (with background polling enabled)
    // so alerts still fire even if the cashier is currently in another browser tab.
    const { data: inboxOrders = [] } = useOrders(
        shouldSkipAudio ? [] : ["pendiente_online"],
        { refetchIntervalInBackground: !shouldSkipAudio }
    );
    const { silencedIds } = useAudioStore();

    // Instant Supabase Realtime trigger scoped strictly to the active tenant_id
    useEffect(() => {
        if (shouldSkipAudio || !tenantId || typeof supabase.channel !== "function") {
            return;
        }

        const channel = supabase
            .channel(`online-orders-audio-${tenantId}`)
            .on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table: "orders",
                    filter: `tenant_id=eq.${tenantId}`,
                },
                (payload) => {
                    const nextRow = payload.new as { tenant_id?: string; status?: string } | null;
                    const prevRow = payload.old as { tenant_id?: string; status?: string } | null;
                    const rowTenantId = nextRow?.tenant_id ?? prevRow?.tenant_id;
                    if (rowTenantId && rowTenantId !== tenantId) return;

                    if (
                        nextRow?.status === "pendiente_online" ||
                        prevRow?.status === "pendiente_online"
                    ) {
                        queryClient.invalidateQueries({ queryKey: ["orders", tenantId] });
                    }
                }
            )
            .subscribe();

        return () => {
            if (typeof supabase.removeChannel === "function") {
                supabase.removeChannel(channel);
            }
        };
    }, [shouldSkipAudio, tenantId, queryClient]);

    // Filter out orders that the user has immediately acknowledged (silenced)
    // but haven't yet been fully processed with WhatsApp timings.
    const activeAlarms = inboxOrders.filter((o) => !silencedIds.includes(o.id));
    const pendingCount = shouldSkipAudio ? 0 : activeAlarms.length;

    // 4. Handle audio playback based on count bounds
    useEffect(() => {
        if (!audioRef.current) return;
        const audio = audioRef.current;

        if (pendingCount > 0) {
            const playPromise = audio.play();
            if (playPromise !== undefined) {
                playPromise.then(() => {
                    setIsBlocked(false);
                    // If the user accepted the order *while* the browser was spinning up the audio engine,
                    // we must immediately kill it the moment it successfully starts.
                    if (pendingCount === 0) {
                        audio.pause();
                        audio.currentTime = 0;
                    }
                }).catch((error) => {
                    console.warn("Audio autoplay blocked:", error);
                    setIsBlocked(true);
                });
            }
        } else {
            // Forceful stop when counter reaches zero
            audio.pause();
            audio.currentTime = 0;
            setIsBlocked(false);
        }
    }, [pendingCount]);

    const handleEnableAudio = () => {
        if (audioRef.current && pendingCount > 0) {
            audioRef.current.play()
                .then(() => setIsBlocked(false))
                .catch(console.error);
        } else {
            setIsBlocked(false);
        }
    };

    return (
        <>
            {children}
            {!shouldSkipAudio && (
                /* Native browser audio element directly tied to the React DOM */
                <audio ref={audioRef} src="/bell.mp3" loop preload="auto" />
            )}

            {!shouldSkipAudio && isBlocked && (
                <div className="fixed bottom-4 right-4 z-[9999] bg-destructive text-destructive-foreground px-4 py-3 rounded-lg shadow-2xl flex items-center gap-4 animate-in slide-in-from-bottom-5">
                    <div className="text-sm font-medium">🔔 Alertas en silencio por el navegador</div>
                    <button
                        onClick={handleEnableAudio}
                        className="bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-md text-sm font-bold transition-colors whitespace-nowrap"
                    >
                        Activar Sonido
                    </button>
                </div>
            )}
        </>
    );
}
