# Guía de Identidad y Cambio de Marca (Endorsed Brand + Marca Blanca)

Este proyecto está estructurado con una **arquitectura de marca en dos mundos**, lista para cambiar el nombre comercial del producto SaaS y sus íconos en cuestión de minutos sin tocar el resto del código.

---

## Arquitectura de los 2 Mundos

| Mundo | Rutas | Qué marca ve el usuario | Dónde se configura |
| :--- | :--- | :--- | :--- |
| **Mundo A — Panel Interno y App PWA** | `/auth`, `/login/:slug`, `/admin/*`, `/restaurant/*`, `/superadmin` | **Tu producto SaaS** (`[Producto] by MurSat Solutions`) en el ícono instalado, login corporativo y pie discreto. Dentro del panel, la cabecera muestra el **logo y nombre del negocio activo** (`tenant.logo_url` y `tenant.name`). | [`src/config/brand.ts`](src/config/brand.ts) + archivos en [`public/`](public/) |
| **Mundo B — Tienda Online Pública** | `/t/:slug`, `/t/:slug/checkout` | **100% marca del comercio** (nombre, logo, color y manifiesto PWA dinámico servido por [`api/store-manifest.ts`](api/store-manifest.ts)). En el pie solo aparece un discreto `Tecnología por MurSat`. | Configuración de cada negocio en Supabase (`tenants` / `restaurant_info`) |

---

## Cómo aplicar tu nuevo nombre comercial y logo (3 pasos)

### Paso 1 — Editar un solo archivo de configuración
Abre [`src/config/brand.ts`](src/config/brand.ts) y actualiza los campos principales:

```ts
export const BRAND = {
  productName: "Kaja POS",           // ← Tu nuevo nombre comercial
  productShortName: "Kaja POS",      // ← Máx. 12 caracteres (ícono en celular/PC)
  tagline: "Punto de venta e inventario para tu negocio",
  description: "...",
  companyName: "MurSat Solutions",   // ← Casa matriz que respalda y factura
  companyShortName: "MurSat",        // ← Sello "by MurSat" y "Tecnología por MurSat"
  themeColor: "#4F46E5",             // ← Color principal de tu marca SaaS
  backgroundColor: "#F8FAFC",
  assets: {
    favicon: "/favicon.ico",
    icon192: "/pwa-192x192.png",
    icon512: "/pwa-512x512.png",
    maskable512: "/pwa-512x512.png",
    appleTouchIcon: "/pwa-192x192.png",
    logoMark: "/brand-mark.png",     // ← Opcional: isotipo para Login/Consola
  },
} as const;
```

Esto actualiza automáticamente:
- `index.html` (`<title>`, `<meta>`, `theme-color`, `favicon`, `apple-touch-icon`).
- `manifest.webmanifest` generado por `vite-plugin-pwa` (nombre, descripción, colores e íconos al instalar el POS).
- Pantallas de login (`/auth`, `/login/:slug`), restablecimiento de contraseña, consola Superadmin, títulos de pestañas, guía de usuario, mensajes de bienvenida por WhatsApp y prefijos de archivos exportados a Excel.

### Paso 2 — Reemplazar los archivos de imagen en `public/`
Reemplaza los íconos heredados en [`public/`](public/) por los de tu nueva marca (en formato cuadrado PNG/ICO):

| Archivo en `public/` | Tamaño recomendado | Uso |
| :--- | :--- | :--- |
| `public/favicon.ico` | `32×32` / `48×48` (ICO) | Pestaña del navegador |
| `public/pwa-192x192.png` | `192×192` px (PNG cuadrado) | Ícono PWA (Android / iOS `apple-touch-icon`) |
| `public/pwa-512x512.png` | `512×512` px (PNG cuadrado, con margen interno del 10-15%) | Ícono de instalación en Windows/macOS/Android y splash screen |
| `public/brand-mark.png` *(opcional)* | `256×256` px (PNG transparente) | Isotipo mostrado en [`BrandMark.tsx`](src/components/BrandMark.tsx) (si `logoMark` queda vacío `""`, se renderizan las iniciales del producto automáticamente) |

> **Nota sobre íconos antiguos en caché:** Después de reemplazar los PNG/ICO y desplegar en Vercel, el Service Worker (`autoUpdate`) actualizará los recursos automáticamente en la siguiente visita. Si ya tenías instalada la PWA en tu PC o celular con el ícono viejo, desinstálala y vuelve a instalarla para que Windows/Android refresque el ícono del escritorio.

### Paso 3 — Validar y desplegar
```bash
npx tsc --noEmit
npx vitest run
npm run build
```
Luego haz `git commit` y `git push` para publicar en Vercel.

---

## Cómo funciona la Tienda Pública con Marca del Comercio (`/t/:slug`)

1. Al abrir `https://pos.mursatsolutions.com/t/<slug>`, [`StorePage.tsx`](src/pages/store/StorePage.tsx) ejecuta [`applyStoreBranding()`](src/lib/storeBranding.ts).
2. Se reemplaza dinámicamente `<link rel="manifest">` por `/api/store-manifest?slug=<slug>`, además del `favicon`, `apple-touch-icon`, `apple-mobile-web-app-title` y `theme-color`.
3. La función serverless [`api/store-manifest.ts`](api/store-manifest.ts) consulta el comercio activo en Supabase usando únicamente la llave pública `anon` (protegida por la política RLS `public_read_active_web_tenants`) y devuelve un `application/manifest+json` con `id`, `start_url` y `scope` exclusivos en `/t/<slug>`.
4. Si el comercio tiene `logo_url` cargado, se usa su logo; si aún no ha subido logo, cae automáticamente a los íconos de tu plataforma para que la instalación nunca falle.
