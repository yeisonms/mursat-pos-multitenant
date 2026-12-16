import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import {
  EXCEL_COMMON_ERRORS,
  EXCEL_MASTER_DICTIONARY,
  GUIDE_VIDEOS,
  resolveGuideTopicForPath,
  resolveGuideVideo,
} from "@/config/guideVideos";
import UserGuidePage from "@/pages/admin/UserGuidePage";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    tenantId: "tenant-test-1",
    tenant: {
      id: "tenant-test-1",
      name: "Los 2 Krnales",
      slug: "los-2-krnales",
      logo_url: "https://example.com/logo.png",
    },
    hasModule: (mod: string) =>
      [
        "usa_recetas_insumos",
        "usa_mesas",
        "usa_comandas_cocina",
        "usa_domicilios",
        "usa_pedidos_web",
        "usa_clientes",
        "usa_creditos",
        "usa_proveedores",
        "usa_conciliacion_transferencias",
      ].includes(mod),
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        gt: () => Promise.resolve({ count: 4 }),
        maybeSingle: () =>
          Promise.resolve({
            data: { name: "Los 2 Krnales", phone: "3001234567", address: "Calle 1" },
          }),
        then: (resolve: (val: any) => void) => resolve({ count: 2 }),
      };
      return chain;
    },
  },
}));

function renderGuide(initialEntry = "/admin/guia") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/admin/guia" element={<UserGuidePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Sistema de Guía, Videos Contextuales y Diccionario Excel", () => {
  it("resuelve videos configurados (TransferYA) y fallback seguro cuando falta enlace", () => {
    const transferYa = resolveGuideVideo("transferya");
    expect(transferYa.hasVideo).toBe(true);
    expect(transferYa.videoId).toBe("BYt7WUow3Yg");
    expect(transferYa.embedUrl).toContain("youtube-nocookie.com/embed/BYt7WUow3Yg");

    const pending = resolveGuideVideo("productos");
    expect(pending.hasVideo).toBe(false);
    expect(pending.config.quickSteps.length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(GUIDE_VIDEOS)).toHaveLength(12);
  });

  it("mapea rutas administrativas al tema de video contextual correcto", () => {
    expect(resolveGuideTopicForPath("/admin/products")).toBe("productos");
    expect(resolveGuideTopicForPath("/admin/insumos")).toBe("insumos-recetas");
    expect(resolveGuideTopicForPath("/admin/sales", "?tab=rentabilidad")).toBe(
      "gastos-rentabilidad"
    );
    expect(resolveGuideTopicForPath("/admin/sales", "")).toBe("ventas-arqueos");
    expect(resolveGuideTopicForPath("/admin/suppliers")).toBe("proveedores");
    expect(resolveGuideTopicForPath("/admin/credits")).toBe("clientes-creditos");
    expect(resolveGuideTopicForPath("/admin/guia")).toBeNull();
  });

  it("define el diccionario completo del Excel Maestro sincronizado con las 4 hojas", () => {
    expect(Object.keys(EXCEL_MASTER_DICTIONARY)).toEqual([
      "3_Productos",
      "1_Insumos",
      "2_Modificadores",
      "4_Recetas",
    ]);
    const productCols = EXCEL_MASTER_DICTIONARY["3_Productos"].columns.map((c) => c.column);
    expect(productCols).toContain("Nombre*");
    expect(productCols).toContain("Precio*");
    expect(productCols).toContain("Costo");
    expect(productCols).toContain("Modo_Inventario");
    expect(EXCEL_COMMON_ERRORS.length).toBeGreaterThanOrEqual(5);
  });

  it("muestra los módulos nuevos (Créditos, Proveedores, TransferYA) y filtra por ?rol=cajero", () => {
    renderGuide("/admin/guia?rol=cajero");

    expect(
      screen.getByRole("heading", { name: /Conciliación de Transferencias \(TransferYA\)/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Clientes, Créditos \(Fiados\) y Abonos/i })
    ).toBeInTheDocument();
    // Proveedores es solo para admin -> oculto cuando ?rol=cajero está activo
    expect(
      screen.queryByRole("heading", { name: /Proveedores, Compras con Stock y Cuentas por Pagar/i })
    ).not.toBeInTheDocument();

    // Cambiar a Todos los roles vuelve a mostrar Proveedores y Rentabilidad
    fireEvent.click(screen.getByRole("button", { name: /Todos los roles/i }));
    expect(
      screen.getByRole("heading", { name: /Proveedores, Compras con Stock y Cuentas por Pagar/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Rentabilidad y Ganancia Neta \(P&G\)/i })
    ).toBeInTheDocument();
  });

  it("abre el Diccionario del Excel Maestro directamente con ?tab=excel", () => {
    renderGuide("/admin/guia?tab=excel");

    expect(
      screen.getByText(/Diccionario de Columnas del Excel Maestro/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "3_Productos" }));
    expect(screen.getByText("Modo_Inventario")).toBeInTheDocument();
    expect(
      screen.getByText(/5 errores comunes al llenar el Excel/i)
    ).toBeInTheDocument();
  });
});
