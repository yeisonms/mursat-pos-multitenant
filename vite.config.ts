import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";
import { BRAND } from "./src/config/brand";
import { BUSINESS_NICHES } from "./src/data/industries";
import { TRANSFERYA_SEO } from "./src/config/transferya";

/**
 * Reemplaza los marcadores `%BRAND_*%` de index.html con la configuración central
 * de marca (`src/config/brand.ts`), para que el nombre del producto viva en un solo lugar.
 */
function brandHtmlPlugin(): Plugin {
  const escapeHtml = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const tokens: Record<string, string> = {
    "%BRAND_PRODUCT_NAME%": BRAND.productName,
    "%BRAND_TAGLINE%": BRAND.tagline,
    "%BRAND_DESCRIPTION%": BRAND.description,
    "%BRAND_COMPANY_NAME%": BRAND.companyName,
    "%BRAND_WEBSITE%": BRAND.companyWebsite,
    "%BRAND_THEME_COLOR%": BRAND.themeColor,
    "%BRAND_FAVICON%": BRAND.assets.favicon,
    "%BRAND_APPLE_TOUCH_ICON%": BRAND.assets.appleTouchIcon,
    "%BRAND_OG_IMAGE%": `${BRAND.companyWebsite}${BRAND.assets.ogImage}`,
  };
  return {
    name: "brand-html",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return Object.entries(tokens).reduce(
          (acc, [token, value]) => acc.split(token).join(escapeHtml(value)),
          html
        );
      },
    },
  };
}

/**
 * Genera HTML estático por sector (`dist/pos/<slug>/index.html`) para que WhatsApp,
 * Facebook y Google lean el título, descripción y canonical propios de cada nicho
 * sin necesidad de ejecutar JavaScript.
 */
function nicheStaticSeoPlugin(): Plugin {
  const escapeHtml = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const escapeRegExp = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  return {
    name: "niche-static-seo",
    apply: "build",
    closeBundle() {
      const distDir = path.resolve(__dirname, "dist");
      const baseHtmlPath = path.join(distDir, "index.html");
      if (!fs.existsSync(baseHtmlPath)) return;

      const baseHtml = fs.readFileSync(baseHtmlPath, "utf-8");
      const baseTitle = escapeHtml(`${BRAND.productName} — ${BRAND.tagline}`);
      const baseDesc = escapeHtml(BRAND.description);
      const baseUrl = `${BRAND.companyWebsite}/`;

      for (const niche of BUSINESS_NICHES) {
        const nicheUrl = `${BRAND.companyWebsite}/pos/${niche.slug}`;
        const nicheTitle = escapeHtml(niche.seoTitle);
        const nicheDesc = escapeHtml(niche.seoDescription);

        const nicheHtml = baseHtml
          .replace(new RegExp(escapeRegExp(baseTitle), "g"), nicheTitle)
          .replace(new RegExp(escapeRegExp(baseDesc), "g"), nicheDesc)
          .replace(new RegExp(`"${escapeRegExp(baseUrl)}"`, "g"), `"${nicheUrl}"`);

        const outDir = path.join(distDir, "pos", niche.slug);
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, "index.html"), nicheHtml, "utf-8");
      }

      const transferYaUrl = `${BRAND.companyWebsite}/transferya`;
      const transferYaHtml = baseHtml
        .replace(new RegExp(escapeRegExp(baseTitle), "g"), escapeHtml(TRANSFERYA_SEO.title))
        .replace(new RegExp(escapeRegExp(baseDesc), "g"), escapeHtml(TRANSFERYA_SEO.description))
        .replace(new RegExp(`"${escapeRegExp(baseUrl)}"`, "g"), `"${transferYaUrl}"`);

      const transferYaDir = path.join(distDir, "transferya");
      fs.mkdirSync(transferYaDir, { recursive: true });
      fs.writeFileSync(path.join(transferYaDir, "index.html"), transferYaHtml, "utf-8");
    },
  };
}

/**
 * Middleware exclusivo de desarrollo local (`npm run dev`) para simular
 * las funciones Serverless de Vercel ubicadas en `/api/*` usando las variables de `.env`.
 */
function localVercelApiPlugin(mode: string): Plugin {
  return {
    name: "local-vercel-api",
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), "");
      for (const [k, v] of Object.entries(env)) {
        if (process.env[k] === undefined) {
          process.env[k] = v;
        }
      }

      server.middlewares.use(async (req, res, next) => {
        const apiRoute = req.url?.startsWith("/api/reconcile-transfers")
          ? "/api/reconcile-transfers.ts"
          : req.url?.startsWith("/api/store-manifest")
          ? "/api/store-manifest.ts"
          : null;
        if (!apiRoute) {
          return next();
        }

        try {
          const parsedUrl = new URL(req.url, "http://localhost");
          const query: Record<string, string> = {};
          parsedUrl.searchParams.forEach((v, k) => {
            query[k] = v;
          });

          let rawBody = "";
          if (req.method === "POST") {
            await new Promise<void>((resolve, reject) => {
              req.on("data", (chunk) => {
                rawBody += chunk;
              });
              req.on("end", () => resolve());
              req.on("error", reject);
            });
          }

          const vercelReq = Object.assign(req, {
            query,
            body: rawBody ? JSON.parse(rawBody) : {},
          });

          const vercelRes = Object.assign(res, {
            status(code: number) {
              res.statusCode = code;
              return vercelRes;
            },
            json(payload: unknown) {
              if (!res.headersSent) {
                res.setHeader("Content-Type", "application/json; charset=utf-8");
              }
              res.end(JSON.stringify(payload));
              return vercelRes;
            },
          });

          const mod = await server.ssrLoadModule(apiRoute);
          await mod.default(vercelReq, vercelRes);
        } catch (err: any) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(
            JSON.stringify({
              error: err?.message || `Error ejecutando ${apiRoute} en local`,
            })
          );
        }
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    brandHtmlPlugin(),
    nicheStaticSeoPlugin(),
    mode === "development" && componentTagger(),
    mode === "development" && localVercelApiPlugin(mode),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/~oauth/, /^\/api\//, /^\/reset-password/],
      },
      // Mundo A: PWA del panel interno con la marca del PRODUCTO (src/config/brand.ts).
      // La tienda pública /t/:slug sobreescribe el manifest en tiempo de ejecución
      // con /api/store-manifest?slug=... (marca del comercio).
      manifest: {
        id: "/",
        name: BRAND.productName,
        short_name: BRAND.productShortName,
        description: BRAND.description,
        theme_color: BRAND.themeColor,
        background_color: BRAND.backgroundColor,
        display: "standalone",
        orientation: "any",
        scope: "/",
        start_url: "/",
        icons: [
          {
            src: BRAND.assets.icon192,
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: BRAND.assets.icon512,
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: BRAND.assets.maskable512,
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ].filter(Boolean),
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-supabase": ["@supabase/supabase-js", "@tanstack/react-query"],
          "vendor-charts": ["recharts"],
          "vendor-xlsx": ["xlsx"],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
