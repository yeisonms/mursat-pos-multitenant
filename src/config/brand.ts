/**
 * ============================================================================
 *  CONFIGURACIÓN CENTRAL DE MARCA (Arquitectura de Marca Respaldada)
 * ============================================================================
 *
 *  [Nombre del Producto SaaS]  by  [Casa Matriz]
 *       ej. "Kaja POS"         by  "MurSat Solutions"
 *
 *  ➜ Para cambiar el nombre comercial del POS SOLO edita este archivo
 *    y reemplaza los íconos de /public/brand (ver BRANDING.md).
 *
 *  IMPORTANTE: este archivo NO debe importar nada (ni alias "@/"), porque
 *  también lo consumen `vite.config.ts` (manifest PWA + index.html) y
 *  la función serverless `api/store-manifest.ts`.
 *
 *  Mundos de marca:
 *   • Mundo A — Panel interno (POS, admin, login corporativo, PWA instalada):
 *       se usa la marca del PRODUCTO (BRAND.productName).
 *       Dentro del panel la cabecera muestra el negocio activo (tenant.logo_url / tenant.name).
 *   • Mundo B — Tienda online pública (/t/:slug):
 *       100% marca del comercio. Solo un discreto "Tecnología por {companyShortName}".
 * ============================================================================
 */

export const BRAND = {
  /** Nombre comercial del producto SaaS (lo que ve el comerciante y el ícono instalado). */
  productName: "Muvendi",
  /** Nombre corto para el ícono del escritorio / celular (máx. ~12 caracteres). */
  productShortName: "Muvendi",
  /** Frase corta de beneficio comercial. */
  tagline: "Vende fácil. Controla todo",
  /** Descripción larga (SEO, manifest PWA). */
  description:
    "Muvendi — Vende fácil. Controla todo. Plataforma POS Multi-Negocio de ventas, inventario, clientes, créditos y tienda en línea.",

  /** Casa matriz / firma de ingeniería que respalda y factura. */
  companyName: "MurSat Solutions",
  /** Nombre corto de la casa matriz para el sello "by ...". */
  companyShortName: "MurSat",
  /** Sitio web corporativo (opcional). */
  companyWebsite: "https://mursatsolutions.com",

  /** Contacto de soporte (opcional, usado en mensajes y pantallas de bloqueo). */
  supportEmail: "",
  supportWhatsapp: "",

  /** Colores de la marca del producto (PWA, barra del navegador, consola master). */
  themeColor: "#0066FF",
  backgroundColor: "#F8FAFC",

  /**
   * Archivos de identidad visual (en /public). Reemplázalos por los de la nueva marca
   * manteniendo los mismos nombres y tamaños (ver BRANDING.md).
   */
  assets: {
    favicon: "/favicon.ico",
    icon192: "/pwa-192x192.png",
    icon512: "/pwa-512x512.png",
    /** Ícono "maskable" con margen de seguridad (Android recorta en círculo). Opcional. */
    maskable512: "/pwa-512x512.png",
    appleTouchIcon: "/pwa-192x192.png",
    /**
     * Logotipo/isotipo para usar dentro de la interfaz (login, consola, pie de página).
     * Si queda vacío, la interfaz muestra un isotipo con la inicial del producto.
     */
    logoMark: "/brand-mark.png",
  },
} as const;

/** "Kaja POS by MurSat" */
export const BRAND_ENDORSED_NAME = `${BRAND.productName} by ${BRAND.companyShortName}`;

/** Sello para el pie de la tienda pública (Mundo B). */
export const BRAND_STORE_CREDIT = `Tecnología por ${BRAND.companyShortName}`;

/** Sello para el pie del panel interno y login (Mundo A). */
export const BRAND_POWERED_BY = `Desarrollado por ${BRAND.companyName}`;

/** Nombre de la consola master del superadmin. */
export const BRAND_CONSOLE_NAME = `${BRAND.companyName} — Consola ${BRAND.productName}`;

/** Inicial(es) del producto para el isotipo de respaldo cuando no hay logoMark. */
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

/** Título de pestaña del panel: "Aura Cosméticos — Kaja POS". */
export function buildPanelDocumentTitle(tenantName?: string | null): string {
  return tenantName?.trim() ? `${tenantName.trim()} — ${BRAND.productName}` : BRAND.productName;
}
