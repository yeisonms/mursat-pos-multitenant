import { describe, it, expect, afterEach } from "vitest";
import {
  BRAND,
  BRAND_ENDORSED_NAME,
  BRAND_STORE_CREDIT,
  BRAND_FILE_SLUG,
  BRAND_INITIALS,
  buildPanelDocumentTitle,
} from "@/config/brand";
import {
  buildStoreManifest,
  buildShortName,
  sanitizeStoreSlug,
  resolveStoreThemeColor,
} from "@/lib/storeManifest";
import { applyStoreBranding } from "@/lib/storeBranding";

describe("Arquitectura de marca respaldada (Mundo A producto / Mundo B comercio)", () => {
  afterEach(() => {
    document.head.innerHTML = "";
  });

  it("deriva todos los textos de marca desde la configuración central", () => {
    expect(BRAND.productName).toBe("Muvendi");
    expect(BRAND.assets.logoMark).toBe("/brand-mark.png");
    expect(BRAND.assets.logoFull).toBe("/brand-logo-full.png");
    expect(BRAND.assets.ogImage).toBe("/og-muvendi.jpg");
    expect(BRAND_ENDORSED_NAME).toBe(`${BRAND.productName} · ${BRAND.tagline}`);
    expect(BRAND_STORE_CREDIT).toBe(`Tecnología ${BRAND.productName}`);
    expect(BRAND_FILE_SLUG).toMatch(/^[a-z0-9_]+$/);
    expect(BRAND_INITIALS.length).toBeGreaterThan(0);
    expect(buildPanelDocumentTitle("Aura Cosméticos")).toBe(`Aura Cosméticos — ${BRAND.productName}`);
    expect(buildPanelDocumentTitle(null)).toBe(BRAND.productName);
  });

  it("genera un manifest 100% marca del comercio para /t/:slug", () => {
    const manifest = buildStoreManifest(
      {
        name: "Heladería Polar",
        slug: "heladeria-polar",
        logo_url: "https://cdn.example.com/polar.png",
        theme_preset: "rose-beauty",
      },
      "https://pos.example.com"
    );

    expect(manifest.name).toBe("Heladería Polar");
    expect(manifest.start_url).toBe("/t/heladeria-polar");
    expect(manifest.scope).toBe("/t/heladeria-polar");
    expect(manifest.id).toBe("/t/heladeria-polar");
    expect(manifest.theme_color).toBe("#DB2777");
    expect(manifest.icons[0].src).toBe("https://cdn.example.com/polar.png");
    expect(manifest.icons[0].type).toBe("image/png");
    // Respaldo con íconos del producto para no bloquear la instalación
    expect(manifest.icons.some((i) => i.src === `https://pos.example.com${BRAND.assets.icon512}`)).toBe(true);
    expect(JSON.stringify(manifest)).not.toContain(BRAND.productName);
  });

  it("usa íconos del producto cuando el comercio no tiene logo y sanea el slug", () => {
    const manifest = buildStoreManifest({ name: "Piñatería Fiesta Total", slug: "fiesta" });
    expect(manifest.icons).toHaveLength(2);
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(buildShortName("Aura Cosméticos")).toBe("Aura");
    expect(sanitizeStoreSlug(" Aura-Cosmeticos/<script> ")).toBe("aura-cosmeticosscript");
    expect(sanitizeStoreSlug("")).toBeNull();
    expect(resolveStoreThemeColor("desconocido")).toBe(BRAND.themeColor);
  });

  it("cambia y restaura en caliente manifest, favicons múltiples y color al entrar/salir de la tienda", () => {
    document.head.innerHTML = `
      <link rel="manifest" href="/manifest.webmanifest">
      <link rel="icon" href="/favicon.ico" sizes="48x48">
      <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
      <link rel="shortcut icon" href="/favicon.ico">
      <link rel="apple-touch-icon" href="/apple-touch-icon.png">
      <meta name="theme-color" content="#4F46E5">
    `;

    const restore = applyStoreBranding({
      slug: "aura-cosmeticos",
      name: "Aura Cosméticos",
      logoUrl: "https://cdn.example.com/aura.png",
      themePreset: "emerald-fresh",
    });

    expect(document.querySelector('link[rel="manifest"]')!.getAttribute("href")).toBe(
      "/api/store-manifest?slug=aura-cosmeticos"
    );
    const iconsWhileOpen = Array.from(document.querySelectorAll('link[rel="icon"]'));
    expect(iconsWhileOpen).toHaveLength(2);
    expect(iconsWhileOpen.every((el) => el.getAttribute("href") === "https://cdn.example.com/aura.png")).toBe(
      true
    );
    expect(document.querySelector('link[rel="shortcut icon"]')!.getAttribute("href")).toBe(
      "https://cdn.example.com/aura.png"
    );
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute("content")).toBe("#059669");
    expect(
      document.querySelector('meta[name="apple-mobile-web-app-title"]')!.getAttribute("content")
    ).toBe("Aura Cosméticos");

    restore();

    expect(document.querySelector('link[rel="manifest"]')!.getAttribute("href")).toBe(
      "/manifest.webmanifest"
    );
    const restoredIcons = Array.from(document.querySelectorAll('link[rel="icon"]')).map((el) =>
      el.getAttribute("href")
    );
    expect(restoredIcons).toEqual(["/favicon.ico", "/favicon-32x32.png"]);
    expect(document.querySelector('link[rel="shortcut icon"]')!.getAttribute("href")).toBe("/favicon.ico");
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute("content")).toBe("#4F46E5");
    expect(document.querySelector('meta[name="apple-mobile-web-app-title"]')).toBeNull();
  });
});
