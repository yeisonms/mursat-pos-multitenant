declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export type MuvendiAnalyticsEvent =
  | "generate_lead"
  | "click_demo_whatsapp"
  | "demo_pos_checkout"
  | "plan_recommender_used"
  | "view_comparison_table"
  | "open_demo_store"
  | "view_real_screenshot";

/**
 * Envía eventos de conversión a Google Tag / GA4 (`GTM-N6TV925Z`) de forma segura
 * sin lanzar errores en entornos de prueba, SSR o bloqueadores de anuncios.
 */
export function trackEvent(
  eventName: MuvendiAnalyticsEvent,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === "undefined") return;
  try {
    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, params ?? {});
      return;
    }
    if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event: eventName, ...(params ?? {}) });
    }
  } catch {
    // Nunca interrumpir la interacción del usuario si analytics está bloqueado.
  }
}
