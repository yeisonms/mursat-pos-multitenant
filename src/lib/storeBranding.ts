import { BRAND } from "@/config/brand";
import { resolveStoreThemeColor } from "@/lib/storeManifest";

interface StoreBrandingInput {
  slug: string;
  name: string;
  logoUrl?: string | null;
  themePreset?: string | null;
}

function upsertHeadElement<T extends HTMLElement>(
  selector: string,
  create: () => T
): { el: T; created: boolean } {
  const existing = document.head.querySelector<T>(selector);
  if (existing) return { el: existing, created: false };
  const el = create();
  document.head.appendChild(el);
  return { el, created: true };
}

function swapAttr(
  selector: string,
  attr: string,
  value: string,
  create: () => HTMLElement
): () => void {
  const { el, created } = upsertHeadElement(selector, create);
  const previous = el.getAttribute(attr);
  el.setAttribute(attr, value);
  return () => {
    if (created) {
      el.remove();
    } else if (previous === null) {
      el.removeAttribute(attr);
    } else {
      el.setAttribute(attr, previous);
    }
  };
}

function swapAllAttr(
  selector: string,
  attr: string,
  value: string,
  create?: () => HTMLElement
): () => void {
  const existing = Array.from(document.head.querySelectorAll<HTMLElement>(selector));
  if (existing.length === 0) {
    if (!create) return () => {};
    const el = create();
    document.head.appendChild(el);
    el.setAttribute(attr, value);
    return () => el.remove();
  }
  const snapshots = existing.map((el) => ({ el, previous: el.getAttribute(attr) }));
  existing.forEach((el) => el.setAttribute(attr, value));
  return () => {
    snapshots.forEach(({ el, previous }) => {
      if (previous === null) {
        el.removeAttribute(attr);
      } else {
        el.setAttribute(attr, previous);
      }
    });
  };
}

const link = (rel: string) => () => {
  const l = document.createElement("link");
  l.rel = rel;
  return l;
};
const meta = (name: string) => () => {
  const m = document.createElement("meta");
  m.name = name;
  return m;
};

/**
 * Mundo B — Tienda pública /t/:slug:
 * cambia en caliente el manifest PWA, favicon, ícono de iOS, color de barra y título de app
 * por los del COMERCIO. Devuelve una función que restaura la marca del producto al salir.
 */
export function applyStoreBranding(input: StoreBrandingInput): () => void {
  if (typeof document === "undefined") return () => {};

  const logo = input.logoUrl?.trim() || "";
  const restores: (() => void)[] = [
    swapAttr(
      'link[rel="manifest"]',
      "href",
      `/api/store-manifest?slug=${encodeURIComponent(input.slug)}`,
      link("manifest")
    ),
    swapAttr(
      'meta[name="theme-color"]',
      "content",
      resolveStoreThemeColor(input.themePreset),
      meta("theme-color")
    ),
    swapAttr(
      'meta[name="apple-mobile-web-app-title"]',
      "content",
      input.name,
      meta("apple-mobile-web-app-title")
    ),
  ];

  if (logo) {
    restores.push(swapAllAttr('link[rel="icon"]', "href", logo, link("icon")));
    restores.push(swapAllAttr('link[rel="shortcut icon"]', "href", logo));
    restores.push(swapAllAttr('link[rel="apple-touch-icon"]', "href", logo, link("apple-touch-icon")));
  }

  return () => {
    restores.reverse().forEach((restore) => restore());
  };
}

/** Exportado para pruebas: valores por defecto de la marca del producto (Mundo A). */
export const PRODUCT_HEAD_DEFAULTS = {
  manifest: "/manifest.webmanifest",
  themeColor: BRAND.themeColor,
  favicon: BRAND.assets.favicon,
};
