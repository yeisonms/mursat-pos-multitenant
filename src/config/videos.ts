import { TRANSFERYA_VIDEO_ID, extractYouTubeVideoId } from "./transferya";

export { TRANSFERYA_VIDEO_ID, extractYouTubeVideoId };

/**
 * Video general de demostración de Muvendi POS (46 s) usado en la landing principal
 * y como respaldo automático en cualquier comercio que aún no tenga video propio.
 */
export const GENERAL_DEMO_VIDEO_ID = "cZD_XnHeZKQ";
export const GENERAL_DEMO_VIDEO_DURATION = "0:46";

export type BusinessNicheSlug =
  | "cosmeticos"
  | "minimercados"
  | "ferreterias"
  | "papelerias"
  | "ropa-y-calzado"
  | "tecnologia"
  | "licoreras"
  | "pet-shops"
  | "restaurantes"
  | "comidas-rapidas"
  | "heladerias"
  | "cafeterias-panaderias";

export interface NicheVideoEntry {
  /** ID de 11 caracteres o enlace completo de YouTube / Shorts / youtu.be. Déjalo vacío "" para usar el video general. */
  youtubeId: string;
  /** Duración visible en la insignia (ej: "0:50"). Opcional. */
  durationLabel?: string;
  /** Título personalizado opcional para la sección de video del sector. */
  title?: string;
  /** Ruta de miniatura personalizada opcional. Si se omite, usa la miniatura de YouTube. */
  posterSrc?: string;
  /** Formato del video (horizontal "16:9" por defecto, o vertical "9:16" para Shorts/Reels). */
  aspectRatio?: "16:9" | "9:16";
}

/**
 * Configuración centralizada de videos por comercio.
 * Solo pega el ID de YouTube (o el enlace completo) en `youtubeId` del sector correspondiente.
 * Mientras `youtubeId` esté vacío (""), se mostrará automáticamente el video general (`cZD_XnHeZKQ`).
 */
export const NICHE_VIDEOS: Record<BusinessNicheSlug, NicheVideoEntry> = {
  // 1. Cosméticos y Perfumerías -> /pos/cosmeticos
  cosmeticos: {
    youtubeId: "https://youtu.be/-4oEUZsUMyw",
  },
  // 2. Minimercados y Tiendas de Barrio -> /pos/minimercados
  minimercados: {
    youtubeId: "",
  },
  // 3. Ferreterías y Repuestos -> /pos/ferreterias
  ferreterias: {
    youtubeId: "",
  },
  // 4. Papelerías y Piñaterías -> /pos/papelerias
  papelerias: {
    youtubeId: "",
  },
  // 5. Ropa, Calzado y Boutiques -> /pos/ropa-y-calzado
  "ropa-y-calzado": {
    youtubeId: "",
  },
  // 6. Tecnología y Celulares -> /pos/tecnologia
  tecnologia: {
    youtubeId: "",
  },
  // 7. Licoreras y Estancos -> /pos/licoreras
  licoreras: {
    youtubeId: "",
  },
  // 8. Tiendas de Mascotas (Pet Shops) -> /pos/pet-shops
  "pet-shops": {
    youtubeId: "",
  },
  // 9. Restaurantes y Gastrobares -> /pos/restaurantes
  restaurantes: {
    youtubeId: "",
  },
  // 10. Comidas Rápidas y Pizzerías -> /pos/comidas-rapidas
  "comidas-rapidas": {
    youtubeId: "",
  },
  // 11. Heladerías y Fruterías -> /pos/heladerias
  heladerias: {
    youtubeId: "https://youtu.be/H_z883CoijM",
  },
  // 12. Cafeterías y Panaderías -> /pos/cafeterias-panaderias
  "cafeterias-panaderias": {
    youtubeId: "",
  },
};

export interface ResolvedDemoVideo {
  videoId: string;
  youtubeUrl: string;
  embedUrl: string;
  isCustomNicheVideo: boolean;
  durationLabel?: string;
  title?: string;
  aspectRatio: "16:9" | "9:16";
  posterSrc: string;
  fallbackPosterSrc: string;
}

const DEFAULT_FALLBACK_POSTER = "/landing/real/captura-retail-pos.webp";

/**
 * Resuelve qué video mostrar para un comercio (o para la landing general),
 * priorizando `overrideVideoId`, luego `NICHE_VIDEOS[slug]`, y cayendo al video general si falta.
 */
export function resolveNicheVideo(
  slug?: BusinessNicheSlug | null,
  overrideVideoId?: string | null,
  fallbackPosterSrc?: string
): ResolvedDemoVideo {
  const entry = slug ? NICHE_VIDEOS[slug] : undefined;
  const resolvedFallbackPoster = fallbackPosterSrc || DEFAULT_FALLBACK_POSTER;
  const overrideId = overrideVideoId ? extractYouTubeVideoId(overrideVideoId) : "";
  const entryId = entry?.youtubeId ? extractYouTubeVideoId(entry.youtubeId) : "";
  const customId = overrideId || entryId;

  if (customId) {
    return {
      videoId: customId,
      youtubeUrl: `https://youtu.be/${customId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${customId}?autoplay=1&rel=0&modestbranding=1`,
      isCustomNicheVideo: true,
      durationLabel: entry?.durationLabel,
      title: entry?.title,
      aspectRatio: entry?.aspectRatio ?? "16:9",
      posterSrc: entry?.posterSrc || `https://i.ytimg.com/vi/${customId}/hqdefault.jpg`,
      fallbackPosterSrc: resolvedFallbackPoster,
    };
  }

  return {
    videoId: GENERAL_DEMO_VIDEO_ID,
    youtubeUrl: `https://youtu.be/${GENERAL_DEMO_VIDEO_ID}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${GENERAL_DEMO_VIDEO_ID}?autoplay=1&rel=0&modestbranding=1`,
    isCustomNicheVideo: false,
    durationLabel: GENERAL_DEMO_VIDEO_DURATION,
    aspectRatio: "16:9",
    posterSrc: resolvedFallbackPoster,
    fallbackPosterSrc: resolvedFallbackPoster,
  };
}
