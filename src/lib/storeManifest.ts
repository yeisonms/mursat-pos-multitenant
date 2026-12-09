/**
 * Construcción del Web App Manifest dinámico para la Tienda Pública (Mundo B — /t/:slug).
 *
 * Se mantiene libre de alias "@/" (solo imports relativos) porque también lo usa
 * la función serverless de Vercel `api/store-manifest.ts`.
 */
import { BRAND } from "../config/brand";
import { TENANT_THEME_PRESETS, type TenantThemePreset } from "./themes";

export interface StoreManifestTenant {
  name: string;
  slug: string;
  logo_url?: string | null;
  theme_preset?: string | null;
}

export interface WebManifestIcon {
  src: string;
  sizes: string;
  type?: string;
  purpose?: string;
}

export interface StoreWebManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: "standalone";
  orientation: "any";
  theme_color: string;
  background_color: string;
  icons: WebManifestIcon[];
}

/** Normaliza el slug de la URL (solo a-z, 0-9 y guiones). */
export function sanitizeStoreSlug(raw: unknown): string | null {
  const clean = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  return clean.length > 0 && clean.length <= 80 ? clean : null;
}

/** Nombre corto para el ícono del celular (máx. 12 caracteres sin cortar palabras si es posible). */
export function buildShortName(name: string, max = 12): string {
  const clean = name.trim();
  if (clean.length <= max) return clean;
  const firstWords = clean.split(/\s+/).reduce((acc, word) => {
    const candidate = acc ? `${acc} ${word}` : word;
    return candidate.length <= max ? candidate : acc;
  }, "");
  return firstWords || clean.slice(0, max);
}

function guessImageType(url: string): string | undefined {
  const path = url.split("?")[0].toLowerCase();
  if (path.endsWith(".png")) return "image/png";
  if (path.endsWith(".webp")) return "image/webp";
  if (path.endsWith(".svg")) return "image/svg+xml";
  if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
  return undefined;
}

export function resolveStoreThemeColor(themePreset?: string | null): string {
  const preset = themePreset ? TENANT_THEME_PRESETS[themePreset as TenantThemePreset] : undefined;
  return preset?.swatchHex || BRAND.themeColor;
}

/**
 * Manifest 100% marca del comercio. Si el comercio aún no tiene logo,
 * se usan los íconos de la plataforma como respaldo para no bloquear la instalación.
 */
export function buildStoreManifest(
  tenant: StoreManifestTenant,
  origin = ""
): StoreWebManifest {
  const base = origin.replace(/\/+$/, "");
  const storePath = `/t/${tenant.slug}`;
  const logo = tenant.logo_url?.trim() || "";

  const fallbackIcons: WebManifestIcon[] = [
    { src: `${base}${BRAND.assets.icon192}`, sizes: "192x192", type: "image/png" },
    { src: `${base}${BRAND.assets.icon512}`, sizes: "512x512", type: "image/png" },
  ];

  const icons: WebManifestIcon[] = logo
    ? [
        { src: logo, sizes: "192x192", type: guessImageType(logo), purpose: "any" },
        { src: logo, sizes: "512x512", type: guessImageType(logo), purpose: "any" },
        ...fallbackIcons,
      ]
    : fallbackIcons;

  return {
    id: storePath,
    name: tenant.name.trim(),
    short_name: buildShortName(tenant.name),
    description: `Pide en línea en ${tenant.name.trim()}.`,
    start_url: storePath,
    scope: storePath,
    display: "standalone",
    orientation: "any",
    theme_color: resolveStoreThemeColor(tenant.theme_preset),
    background_color: "#FFFFFF",
    icons: icons.map((icon) =>
      icon.type ? icon : { src: icon.src, sizes: icon.sizes, purpose: icon.purpose }
    ),
  };
}
