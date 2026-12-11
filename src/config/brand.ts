/**
 * ============================================================================
 *  CONFIGURACIÓN CENTRAL DE MARCA — MUVENDI
 * ============================================================================
 *
 *  Mundos de marca:
 *   • Mundo A — Panel interno (POS, admin, login, consola SaaS, PWA instalada):
 *       identidad 100% Muvendi ("Vende fácil. Controla todo").
 *       Dentro del panel de cada tienda, la cabecera muestra el logo y nombre
 *       del negocio activo (tenant.logo_url / tenant.name).
 *   • Mundo B — Tienda online pública (/t/:slug):
 *       100% marca del comercio (nombre, logo, color y manifest dinámico).
 *       Solo un discreto "Tecnología Muvendi" en el pie de página.
 *
 *  IMPORTANTE: sin alias "@/" para compatibilidad con vite.config.ts y Vercel API.
 * ============================================================================
 */

export const BRAND = {
  /** Nombre comercial oficial de la plataforma. */
  productName: "Muvendi",
  /** Nombre corto para el ícono del escritorio / celular (máx. ~12 caracteres). */
  productShortName: "Muvendi",
  /** Eslogan oficial de marca. */
  tagline: "Vende fácil. Controla todo",
  /** Descripción larga (SEO, Open Graph, manifest PWA). */
  description:
    "Sistema POS para tiendas, restaurantes y heladerías en Colombia. Controla ventas, inventario, fiados, transferencias y tu tienda online desde $59.900/mes.",

  /** Entidad / nombre de marca visible en consola, soporte y correos. */
  companyName: "Muvendi",
  /** Nombre corto para sellos y banners. */
  companyShortName: "Muvendi",
  /** Dominio y sitio web oficial. */
  domain: "muvendi.app",
  companyWebsite: "https://muvendi.app",

  /** Contacto de soporte (opcional, usado en mensajes y pantallas de bloqueo). */
  supportEmail: "mursatsolutions@gmail.com",
  supportWhatsapp: "3144886484",

  /** Colores principales de Muvendi (PWA, barra del navegador, consola SaaS). */
  themeColor: "#0066FF",
  backgroundColor: "#F8FAFC",

  /** Archivos de identidad visual oficial generados en /public. */
  assets: {
    favicon: "/favicon.ico",
    icon192: "/pwa-192x192.png",
    icon512: "/pwa-512x512.png",
    maskable512: "/pwa-512x512.png",
    appleTouchIcon: "/apple-touch-icon.png",
    /** Imagen Open Graph oficial (1200x630 < 300 KB) para WhatsApp y redes. */
    ogImage: "/og-muvendi.jpg",
    /** Isotipo "M" con fondo transparente. */
    logoMark: "/brand-mark.png",
    /** Logotipo horizontal completo ("Muvendi · Vende fácil. Controla todo"). */
    logoFull: "/brand-logo-full.png",
  },
} as const;

/** "Muvendi · Vende fácil. Controla todo" */
export const BRAND_ENDORSED_NAME = `${BRAND.productName} · ${BRAND.tagline}`;

/** Sello para el pie de la tienda pública (Mundo B). */
export const BRAND_STORE_CREDIT = `Tecnología ${BRAND.productName}`;

/** Sello para el pie del panel interno y login (Mundo A). */
export const BRAND_POWERED_BY = `${BRAND.productName} — ${BRAND.tagline}`;

/** Título de la consola master del superadmin. */
export const BRAND_CONSOLE_NAME = `${BRAND.productName} — Consola SaaS Multi-Negocio`;

/** Inicial(es) de respaldo si no carga el isotipo. */
export const BRAND_INITIALS = BRAND.productName
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((w) => w[0]!.toUpperCase())
  .join("");

/** Slug seguro del producto para nombres de archivo exportados (Excel, PDF). */
export const BRAND_FILE_SLUG = BRAND.productName
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "_")
  .replace(/^_+|_+$/g, "");

/** Título de pestaña del panel: "Aura Cosméticos — Muvendi". */
export function buildPanelDocumentTitle(tenantName?: string | null): string {
  return tenantName?.trim() ? `${tenantName.trim()} — ${BRAND.productName}` : BRAND.productName;
}
