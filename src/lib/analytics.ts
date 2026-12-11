declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

export type MuvendiAnalyticsEvent =
  | "generate_lead"
  | "click_demo_whatsapp"
  | "demo_pos_checkout"
  | "plan_recommender_used"
  | "view_comparison_table"
  | "open_demo_store"
  | "view_real_screenshot"
  | "play_demo_video"
  | "transferya_demo_reconcile"
  | "select_business_niche";

/**
 * Envía eventos de conversión a Google Tag / GA4 (`GTM-N6TV925Z`) y Meta Pixel
 * (`2260180094560501`) de forma segura sin lanzar errores en entornos de prueba
 * o bloqueadores de anuncios.
 */
export function trackEvent(
  eventName: MuvendiAnalyticsEvent,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === "undefined") return;
  try {
    // 1. Google Tag / GA4
    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, params ?? {});
    } else if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event: eventName, ...(params ?? {}) });
    }

    // 2. Meta Pixel (Facebook / Instagram Ads)
    if (typeof window.fbq === "function") {
      if (eventName === "generate_lead") {
        window.fbq("track", "Lead", {
          content_name: String(params?.plan_label || "Demo Muvendi"),
          ...(params ?? {}),
        });
      } else if (eventName === "view_comparison_table") {
        window.fbq("track", "ViewContent", {
          content_name: "Comparativa de Planes Muvendi",
          ...(params ?? {}),
        });
      } else if (eventName === "open_demo_store") {
        window.fbq("trackCustom", "OpenDemoStore", params ?? {});
      } else if (eventName === "demo_pos_checkout") {
        window.fbq("trackCustom", "DemoPosCheckout", params ?? {});
      } else if (eventName === "plan_recommender_used") {
        window.fbq("trackCustom", "PlanRecommenderUsed", params ?? {});
      } else if (eventName === "play_demo_video") {
        window.fbq("trackCustom", "PlayDemoVideo", params ?? {});
      } else if (eventName === "transferya_demo_reconcile") {
        window.fbq("trackCustom", "TransferYaDemoReconcile", params ?? {});
      } else if (eventName === "select_business_niche") {
        window.fbq("track", "ViewContent", {
          content_name: String(params?.niche_name || "Sector Muvendi"),
          ...(params ?? {}),
        });
      }
    }
  } catch {
    // Nunca interrumpir la interacción del usuario si analytics está bloqueado.
  }
}
