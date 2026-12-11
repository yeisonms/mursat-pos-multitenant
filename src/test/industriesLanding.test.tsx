import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { BUSINESS_NICHES, getBusinessNicheBySlug } from "@/data/industries";
import { SAAS_PLANS } from "@/lib/themes";
import LandingPage from "@/pages/LandingPage";
import IndustryLandingPage from "@/pages/IndustryLandingPage";
import TransferYaPage from "@/pages/TransferYaPage";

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

  it("renderiza TransferYaPage en /transferya con enlace oficial y simulador 1 a 1", () => {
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

    fireEvent.click(screen.getByRole("button", { name: /Cruzar 1 a 1/i }));
    expect(screen.getByText("3 de 4")).toBeInTheDocument();
  });
});
