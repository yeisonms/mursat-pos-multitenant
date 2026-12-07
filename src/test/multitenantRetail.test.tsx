import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import * as XLSX from "xlsx";
import { resolveTenantModules } from "@/contexts/AuthContext";
import { getDefaultRouteForRole, getAdminIndexRouteForRole } from "@/lib/roleAccess";
import { findProductByBarcodeOrSku } from "@/hooks/useProducts";
import { parseMasterWorkbook } from "@/lib/excelCatalog";
import ProtectedRoute from "@/components/ProtectedRoute";
import type { Product } from "@/types/database";

const mockAuth = {
  session: { user: { id: "u-retail" } } as any,
  user: { id: "u-retail" } as any,
  loading: false,
  profileLoading: false,
  isActive: true,
  role: "admin" as string | null,
  tenantId: "t-cosmeticos",
  tenant: {
    id: "t-cosmeticos",
    name: "Cosméticos Luna",
    slug: "cosmeticos-luna",
    business_type: "retail",
    is_active: true,
    active_modules: {
      usa_mesas: false,
      usa_comandas_cocina: false,
      usa_codigo_barras: true,
      usa_stock_directo: true,
      usa_recetas_insumos: false,
      usa_pedidos_web: true,
      usa_finanzas_gastos: true,
    },
  } as any,
  isSuperadmin: false,
  modules: resolveTenantModules({
    usa_mesas: false,
    usa_comandas_cocina: false,
    usa_codigo_barras: true,
    usa_stock_directo: true,
    usa_recetas_insumos: false,
  }),
  hasModule: (key: string) =>
    Boolean(
      resolveTenantModules({
        usa_mesas: false,
        usa_comandas_cocina: false,
        usa_codigo_barras: true,
        usa_stock_directo: true,
        usa_recetas_insumos: false,
      })[key as keyof ReturnType<typeof resolveTenantModules>]
    ),
  refreshProfile: vi.fn(),
  signOut: vi.fn(),
};

vi.mock("@/contexts/AuthContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/contexts/AuthContext")>();
  return {
    ...actual,
    useAuth: () => mockAuth,
  };
});

describe("Multi-Tenant & Retail POS capabilities", () => {
  beforeEach(() => {
    mockAuth.tenant.is_active = true;
    mockAuth.isSuperadmin = false;
    mockAuth.role = "admin";
  });

  it("adapts default routes when usa_mesas or usa_recetas_insumos are disabled (Retail)", () => {
    const retailModules = resolveTenantModules({
      usa_mesas: false,
      usa_comandas_cocina: false,
      usa_recetas_insumos: false,
      usa_codigo_barras: true,
      usa_stock_directo: true,
    });

    expect(getDefaultRouteForRole("mesero", retailModules)).toBe("/restaurant/counter");
    expect(getDefaultRouteForRole("cajero", retailModules)).toBe("/restaurant/counter");
    expect(getAdminIndexRouteForRole("cajero", retailModules)).toBe("/admin/sales");
  });

  it("matches products instantaneously by exact barcode or case-insensitive SKU", () => {
    const catalog: Product[] = [
      {
        id: "p1",
        name: "Labial Mate Terciopelo",
        description: null,
        sku: "COS-LAB-01",
        barcode: "7702004003508",
        price: 25000,
        cost: 11000,
        category_id: "c1",
        image_url: null,
        is_available: true,
        is_tax_included: true,
        is_favorite: true,
        is_visible_online: true,
        inventory_mode: "direct",
        stock_quantity: 18,
      },
      {
        id: "p2",
        name: "Globo Metalizado Inactivo",
        description: null,
        sku: "FIE-GLO-99",
        barcode: "7709999999999",
        price: 8000,
        cost: 2500,
        category_id: "c2",
        image_url: null,
        is_available: false,
        is_tax_included: true,
        is_favorite: false,
        is_visible_online: false,
        inventory_mode: "direct",
        stock_quantity: 0,
      },
    ];

    expect(findProductByBarcodeOrSku(catalog, " 7702004003508 ")?.id).toBe("p1");
    expect(findProductByBarcodeOrSku(catalog, "cos-lab-01")?.id).toBe("p1");
    // Los productos inactivos no deben agregarse al escanear
    expect(findProductByBarcodeOrSku(catalog, "7709999999999")).toBeUndefined();
    expect(findProductByBarcodeOrSku(catalog, "NO-EXISTE")).toBeUndefined();
  });

  it("parses Retail Excel sheets with numeric EAN-13 barcodes, SKU, direct stock and purchase cost", () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      {
        SKU: "COS-BASE-02",
        Codigo_Barras: 7701234567890,
        Nombre: "Base Líquida Cobertura Total",
        Categoria: "Maquillaje Rostro",
        Precio_Venta: 42000,
        Precio_Compra: 19500,
        Modo_Inventario: "directo",
        Stock_Inicial: 35,
        Stock_Minimo: 5,
        Disponible: "SI",
      },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "3_Productos");

    const parsed = parseMasterWorkbook(wb);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.products).toHaveLength(1);
    expect(parsed.products[0]).toMatchObject({
      sku: "COS-BASE-02",
      barcode: "7701234567890",
      name: "Base Líquida Cobertura Total",
      category_name: "Maquillaje Rostro",
      price: 42000,
      cost: 19500,
      inventory_mode: "direct",
      initial_stock: 35,
      min_stock: 5,
      track_inventory: true,
    });
  });

  it("blocks access cleanly when the tenant subscription is paused (is_active = false)", () => {
    mockAuth.tenant.is_active = false;
    render(
      <MemoryRouter>
        <ProtectedRoute>
          <div>Contenido Privado</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.queryByText("Contenido Privado")).not.toBeInTheDocument();
    expect(screen.getByText("Negocio temporalmente inactivo")).toBeInTheDocument();
    expect(screen.getByText("Cosméticos Luna")).toBeInTheDocument();
  });
});
