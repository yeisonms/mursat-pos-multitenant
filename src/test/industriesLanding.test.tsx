import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { BUSINESS_NICHES, getBusinessNicheBySlug } from "@/data/industries";
import { SAAS_PLANS } from "@/lib/themes";
import LandingPage from "@/pages/LandingPage";
import IndustryLandingPage from "@/pages/IndustryLandingPage";
import TransferYaPage from "@/pages/TransferYaPage";
import { DemoVideoSection } from "@/components/landing/DemoVideoSection";
import { extractYouTubeVideoId } from "@/config/transferya";
import {
  GENERAL_DEMO_VIDEO_ID,
  NICHE_VIDEOS,
  resolveNicheVideo,
} from "@/config/videos";

describe("Directorio de Comercios (Fase A) y Páginas por Sector /pos/:slug (Fase B)", () => {
  it("define 12 comercios reales con slugs únicos, planes válidos y capturas existentes", () => {
    expect(BUSINESS_NICHES).toHaveLength(12);
    const slugs = new Set(BUSINESS_NICHES.map((n) => n.slug));
    expect(slugs.size).toBe(12);

    for (const niche of BUSINESS_NICHES) {
      expect(SAAS_PLANS[niche.recommendedPlan]).toBeDefined();
      expect(niche.screenshotSrc.startsWith("/landing/real/captura-")).toBe(true);
      expect(niche.screenshotSrc.endsWith(".webp")).toBe(true);
      expect(niche.howMuvendiAdapts.length).toBeGreaterThanOrEqual(3);
      expect(niche.painPoints.length).toBeGreaterThanOrEqual(3);
      expect(getBusinessNicheBySlug(niche.slug)?.name).toBe(niche.name);
    }
    expect(getBusinessNicheBySlug("inexistente")).toBeUndefined();
  });

  it("renderiza el directorio interactivo en LandingPage y actualiza la ficha al elegir Ferreterías", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/Explora cómo se adapta Muvendi a 12 comercios reales/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Ferreterías y Repuestos/i }));
    expect(
      screen.getByText(/Controla miles de referencias, facturas a proveedores y tu dinero en bodega/i)
    ).toBeInTheDocument();

    const detailLink = screen.getByRole("link", {
      name: /Ver página de Ferretería/i,
    });
    expect(detailLink).toHaveAttribute("href", "/pos/ferreterias");
  }, 15000);

  it("renderiza IndustryLandingPage en /pos/ferreterias y redirige si el slug no existe", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/pos/ferreterias"]}>
        <Routes>
          <Route path="/pos/:slug" element={<IndustryLandingPage />} />
          <Route path="/home" element={<div>Home Redirect</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      screen.getByRole("heading", { level: 1 })
    ).toHaveTextContent(/Controla miles de referencias, facturas a proveedores/i);
    expect(screen.getByText(/Plan Pro — Restaurantes, Heladerías y Web/i)).toBeInTheDocument();
    expect(screen.getByText(/\$89\.900/i)).toBeInTheDocument();

    unmount();

    render(
      <MemoryRouter initialEntries={["/pos/sector-que-no-existe"]}>
        <Routes>
          <Route path="/pos/:slug" element={<IndustryLandingPage />} />
          <Route path="/home" element={<div>Home Redirect</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText("Home Redirect")).toBeInTheDocument();
  });

  it("renderiza TransferYaPage en /transferya con enlace oficial, video de YouTube y simulador 1 a 1", () => {
    expect(extractYouTubeVideoId("https://youtu.be/BYt7WUow3Yg")).toBe("BYt7WUow3Yg");
    expect(extractYouTubeVideoId("https://www.youtube.com/watch?v=BYt7WUow3Yg&t=5s")).toBe(
      "BYt7WUow3Yg"
    );
    expect(extractYouTubeVideoId("BYt7WUow3Yg")).toBe("BYt7WUow3Yg");

    render(
      <MemoryRouter initialEntries={["/transferya"]}>
        <Routes>
          <Route path="/transferya" element={<TransferYaPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      screen.getAllByText(/Un comprobante no siempre significa que te pagaron/i).length
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole("link", { name: /Ir a la página oficial de transferYA/i })
    ).toHaveAttribute("href", "https://www.transferya.app/landing");

    const playBtn = screen.getByRole("button", {
      name: /Reproducir video explicativo de transferYA/i,
    });
    fireEvent.click(playBtn);
    const iframe = screen.getByTitle(/Cómo funciona transferYA con Muvendi POS/i);
    expect(iframe).toHaveAttribute(
      "src",
      expect.stringContaining("https://www.youtube-nocookie.com/embed/BYt7WUow3Yg")
    );

    fireEvent.click(screen.getByRole("button", { name: /Cruzar 1 a 1/i }));
    expect(screen.getByText("3 de 4")).toBeInTheDocument();
  });

  it("configura los 12 comercios en NICHE_VIDEOS y resuelve video propio o respaldo general", () => {
    for (const niche of BUSINESS_NICHES) {
      expect(NICHE_VIDEOS[niche.slug]).toBeDefined();
      expect(typeof NICHE_VIDEOS[niche.slug].youtubeId).toBe("string");
    }

    const fallback = resolveNicheVideo("cosmeticos", "");
    if (!NICHE_VIDEOS.cosmeticos.youtubeId) {
      expect(fallback.videoId).toBe(GENERAL_DEMO_VIDEO_ID);
      expect(fallback.isCustomNicheVideo).toBe(false);
    }

    const fromRawId = resolveNicheVideo("cosmeticos", "AbCdEfGhI12");
    expect(fromRawId.videoId).toBe("AbCdEfGhI12");
    expect(fromRawId.isCustomNicheVideo).toBe(true);
    expect(fromRawId.embedUrl).toContain("https://www.youtube-nocookie.com/embed/AbCdEfGhI12");

    const fromShortUrl = resolveNicheVideo("heladerias", "https://youtu.be/XyZ12345678");
    expect(fromShortUrl.videoId).toBe("XyZ12345678");
    expect(fromShortUrl.isCustomNicheVideo).toBe(true);

    const fromWatchUrl = resolveNicheVideo(
      "restaurantes",
      "https://www.youtube.com/watch?v=QwErTyUiO90&feature=youtu.be"
    );
    expect(fromWatchUrl.videoId).toBe("QwErTyUiO90");
    expect(fromWatchUrl.isCustomNicheVideo).toBe(true);

    const fromShortsUrl = resolveNicheVideo(
      "cafeterias-panaderias",
      "https://www.youtube.com/shorts/ZxCvBnM1234"
    );
    expect(fromShortsUrl.videoId).toBe("ZxCvBnM1234");
    expect(fromShortsUrl.isCustomNicheVideo).toBe(true);
  });

  it("renderiza DemoVideoSection con video específico por comercio y lo reproduce al hacer clic", () => {
    const cosmeticos = getBusinessNicheBySlug("cosmeticos")!;
    render(
      <DemoVideoSection
        niche={cosmeticos}
        videoIdOverride="https://youtu.be/CosMetIc123"
        onRequestDemo={() => {}}
      />
    );

    expect(screen.getByText(/Video para Tienda de Cosméticos/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Mira cómo funciona Muvendi en tu Tienda de Cosméticos/i)
    ).toBeInTheDocument();

    const playBtn = screen.getByRole("button", {
      name: /Reproducir video demostrativo de Muvendi para Cosméticos y Perfumerías/i,
    });
    fireEvent.click(playBtn);

    const iframe = screen.getByTitle(/Muvendi POS para Cosméticos y Perfumerías/i);
    expect(iframe).toHaveAttribute(
      "src",
      expect.stringContaining("https://www.youtube-nocookie.com/embed/CosMetIc123")
    );
  });

  it("muestra la sección de video en /pos/cosmeticos y reproduce el video resuelto al hacer clic", () => {
    const cosmeticos = getBusinessNicheBySlug("cosmeticos")!;
    const expectedVideo = resolveNicheVideo("cosmeticos", cosmeticos.videoId);

    render(
      <MemoryRouter initialEntries={["/pos/cosmeticos"]}>
        <Routes>
          <Route path="/pos/:slug" element={<IndustryLandingPage />} />
        </Routes>
      </MemoryRouter>
    );

    const playBtn = screen.getByRole("button", {
      name: /Reproducir video demostrativo de Muvendi para Cosméticos y Perfumerías/i,
    });
    fireEvent.click(playBtn);

    const iframe = screen.getByTitle(/Muvendi POS para Cosméticos y Perfumerías/i);
    expect(iframe).toHaveAttribute(
      "src",
      expect.stringContaining(`https://www.youtube-nocookie.com/embed/${expectedVideo.videoId}`)
    );
  });
});
