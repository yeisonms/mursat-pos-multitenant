import { createClient } from "@supabase/supabase-js";
import { buildStoreManifest, sanitizeStoreSlug } from "../src/lib/storeManifest";

/**
 * GET /api/store-manifest?slug=aura-cosmeticos
 *
 * Mundo B (tienda pública /t/:slug): devuelve un Web App Manifest con el nombre,
 * logo y color del COMERCIO, para que al instalar la tienda en el celular del
 * comprador aparezca la marca del negocio y no la del software.
 *
 * Solo usa la llave pública (anon) y la política RLS `public_read_active_web_tenants`,
 * por lo que únicamente expone tiendas activas con pedidos web habilitados.
 */
export default async function handler(req: any, res: any) {
  const slug = sanitizeStoreSlug(req.query?.slug);
  if (!slug) {
    res.status(400).json({ error: "Parámetro slug inválido" });
    return;
  }

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !anonKey) {
    res.status(500).json({ error: "Supabase no configurado en el servidor" });
    return;
  }

  try {
    const client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await client
      .from("tenants")
      .select("name, slug, logo_url, theme_preset")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (error || !data) {
      res.status(404).json({ error: "Tienda no encontrada" });
      return;
    }

    const proto = (req.headers?.["x-forwarded-proto"] as string) || "https";
    const host = (req.headers?.["x-forwarded-host"] as string) || req.headers?.host || "";
    const origin = host ? `${proto}://${host}` : "";

    const manifest = buildStoreManifest(data as any, origin);

    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
    res.statusCode = 200;
    res.end(JSON.stringify(manifest));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Error generando el manifest" });
  }
}
