/**
 * Configuración centralizada de la integración comercial Muvendi × transferYA.
 * Sin alias "@/" para compatibilidad con vite.config.ts.
 */
export const TRANSFERYA_OFFICIAL_URL = "https://www.transferya.app/landing";

/**
 * ID del video de YouTube explicativo de transferYA.
 * Pega aquí el ID (por ejemplo "cZD_XnHeZKQ") apenas esté publicado para activarlo en /transferya.
 */
export const TRANSFERYA_VIDEO_ID = "https://youtube.com/shorts/7CzFjlMeV5o";

export const TRANSFERYA_SEO = {
  title: "Muvendi × transferYA — Verifica pagos Nequi y banco sin comprobantes falsos",
  description:
    "Valida transferencias de Nequi, Daviplata y banco 1 a 1 en tu caja POS sin entregar claves bancarias. Combo desde +$20.000/mes en Plan Pro o gratis en Empresarial.",
} as const;
