/**
 * Configuración centralizada de la integración comercial Muvendi × transferYA.
 * Sin alias "@/" para compatibilidad con vite.config.ts.
 */
export const TRANSFERYA_OFFICIAL_URL = "https://www.transferya.app/landing";

/**
 * ID del video de YouTube explicativo de transferYA (`https://youtu.be/BYt7WUow3Yg`).
 */
export const TRANSFERYA_VIDEO_ID = "BYt7WUow3Yg";

/**
 * Extrae el ID de 11 caracteres desde cualquier formato de URL de YouTube o desde un ID directo,
 * evitando iframes rotos si se pega un enlace completo.
 */
export function extractYouTubeVideoId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const vParam = parsed.searchParams.get("v");
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
      return vParam;
    }

    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parsed.hostname.includes("youtu.be") && parts[0]) {
      return parts[0].slice(0, 11);
    }

    const embedIdx = parts.findIndex((p) => p === "embed" || p === "shorts" || p === "live");
    if (embedIdx !== -1 && parts[embedIdx + 1]) {
      return parts[embedIdx + 1].slice(0, 11);
    }
  } catch {
    // Fallback regex si no es una URL parseable
  }

  const fallback = trimmed.match(/(?:v=|\/)([a-zA-Z0-9_-]{11})(?:[?&/]|$)/);
  return fallback?.[1] ?? "";
}

export const TRANSFERYA_SEO = {
  title: "Muvendi × transferYA — Verifica pagos Nequi y banco sin comprobantes falsos",
  description:
    "Valida transferencias de Nequi, Daviplata y banco 1 a 1 en tu caja POS sin entregar claves bancarias. Combo desde +$20.000/mes en Plan Pro o gratis en Empresarial.",
} as const;
