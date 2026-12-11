import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LandingPage from "@/pages/LandingPage";
import { SAAS_PLANS, getPlanMaxUsers, getRecommendedModulesForPlan } from "@/lib/themes";
import { computeRecommendedPlan } from "@/components/landing/PlanComparisonAndRecommender";

describe("LandingPage comercial y planes oficiales de Muvendi", () => {
  it("define límites de usuarios y módulos recomendados para Plan Esencial y Plan Pro", () => {
    expect(SAAS_PLANS.emprendedor.name).toBe("Plan Esencial");
    expect(SAAS_PLANS.emprendedor.suggestedMonthlyCop).toBe(59900);
    expect(SAAS_PLANS.pro.name).toBe("Plan Pro");
    expect(SAAS_PLANS.pro.suggestedMonthlyCop).toBe(89900);
    expect(SAAS_PLANS.empresarial.suggestedMonthlyCop).toBe(159900);

    expect(getPlanMaxUsers("emprendedor")).toBe(3);
    expect(getPlanMaxUsers("pro")).toBe(8);
    expect(getPlanMaxUsers("empresarial")).toBeNull();

    const esencialMods = getRecommendedModulesForPlan("emprendedor", "retail");
    expect(esencialMods.usa_codigo_barras).toBe(true);
    expect(esencialMods.usa_finanzas_gastos).toBe(true);
    expect(esencialMods.usa_conciliacion_transferencias).toBe(false);
    expect(esencialMods.usa_pedidos_web).toBe(false);
    expect(esencialMods.usa_creditos).toBe(false);

    const proFoodMods = getRecommendedModulesForPlan("pro", "heladeria");
    expect(proFoodMods.usa_pedidos_web).toBe(true);
    expect(proFoodMods.usa_creditos).toBe(true);
    expect(proFoodMods.usa_recetas_insumos).toBe(true);
    expect(proFoodMods.usa_mesas).toBe(true);
    expect(proFoodMods.usa_conciliacion_transferencias).toBe(false);

    const entMods = getRecommendedModulesForPlan("empresarial", "retail");
    expect(entMods.usa_conciliacion_transferencias).toBe(true);
    expect(entMods.usa_control_empresarial).toBe(true);
  });

  it("renderiza hero, pestañas de industrias, planes actualizados y ciclos mensual/trimestral/anual", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Vende fácil/i);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Controla todo/i);
    expect(screen.getByText(/Desde \$59\.900 al mes/i)).toBeInTheDocument();
    expect(screen.getAllByText("Plan Esencial").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Plan Pro").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Plan Empresarial")).toBeInTheDocument();

    // Probar el simulador POS interactivo del Hero (cobra la venta precargada y descuenta stock)
    expect(screen.getByText("Stock: 8")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Cobrar venta/i));
    expect(screen.getByText(/Venta #1048 cobrada/i)).toBeInTheDocument();
    expect(screen.getByText("Stock: 7")).toBeInTheDocument();

    // Cambiar de comercio en el selector unificado y verificar captura real del módulo
    fireEvent.click(screen.getByRole("button", { name: /Restaurantes y Gastrobares/i }));
    expect(
      screen.getByAltText(/Captura real del módulo de Restaurantes y Gastrobares en Muvendi/i)
    ).toHaveAttribute("src", "/landing/real/captura-restaurante-mesas.webp");

    // Verificar sección de video demo arriba, los pilares, transferYA (/transferya) y Sin/Con Muvendi
    expect(screen.getByText(/Mira cómo funciona en el día a día/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Reproducir video demostrativo de Muvendi/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Tu negocio abierto, incluso cuando cierras/i)).toBeInTheDocument();
    const demoStoreLink = screen.getByRole("link", { name: /Probar tienda demo en vivo/i });
    expect(demoStoreLink).toHaveAttribute("href", "/t/aura-cosmeticos");
    expect(
      screen.getByLabelText(/Código QR escaneable de la tienda demo Aura Cosméticos/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Vender mucho no siempre significa ganar mucho/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Proveedores y Facturas/i));
    expect(
      screen.getByAltText(/Captura real del módulo de Proveedores y Cuentas por Pagar/i)
    ).toHaveAttribute("src", "/landing/real/captura-proveedores.webp");
    expect(screen.getByText(/Que tu inventario no vuelva a ser una sorpresa/i)).toBeInTheDocument();
    expect(screen.getByText(/Un comprobante no siempre significa que te pagaron/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Conoce cómo funciona transferYA/i })
    ).toHaveAttribute("href", "/transferya");
    fireEvent.click(screen.getByRole("button", { name: /Cruzar 1 a 1/i }));
    expect(screen.getByText("3 de 4")).toBeInTheDocument();
    expect(screen.getByText(/\+\$20\.000 \/ mes/i)).toBeInTheDocument();
    expect(screen.getByText(/Sin Muvendi \(cuaderno o Excel suelto\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Con Muvendi funcionando en tu local/i)).toBeInTheDocument();

    // Verificar equivalencia diaria en tarjetas y tabla comparativa plegada por defecto
    expect(screen.getAllByText(/Equivale a ~/i).length).toBe(3);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ver tabla/i }));
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText(/Combo \+\$20\.000\/mes/i)).toBeInTheDocument();

    // Cambiar a facturación trimestral (-12%)
    fireEvent.click(screen.getByText(/^Trimestral$/i));
    expect(screen.getAllByText(/Facturado trimestralmente/i).length).toBe(3);

    // Cambiar a facturación anual (-20%)
    fireEvent.click(screen.getByText(/Pago Anual/i));
    expect(screen.getAllByText(/Facturado anualmente/i).length).toBe(3);

    // Verificar sección de Confianza, argumento $1.000/día, comparador, recomendador y 10 FAQs
    expect(screen.getByText(/Tu negocio merece tecnología en la que puedas confiar/i)).toBeInTheDocument();
    expect(screen.getByText(/\$1\.000 adicionales al día/i)).toBeInTheDocument();
    expect(screen.getByText(/Comparativa detallada entre planes/i)).toBeInTheDocument();
    expect(screen.getByText(/Descubre qué plan es ideal para ti/i)).toBeInTheDocument();
    expect(screen.getByText(/¿Muvendi incluye facturación electrónica DIAN\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Tu negocio ya tiene suficiente trabajo/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /¿Dudas\? Escríbenos/i })).toBeInTheDocument();

    // Probar recomendador interactivo en UI (Tienda sin extras -> Esencial; marcar alto flujo -> Empresarial)
    expect(screen.getByText("Muvendi Esencial")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Más de 8 usuarios, múltiples impresoras o alto flujo/i));
    expect(screen.getByText("Muvendi Empresarial")).toBeInTheDocument();
  }, 15000);

  it("recomienda el plan correcto según tipo de negocio y necesidades reales", () => {
    expect(computeRecommendedPlan("retail", []).planCode).toBe("emprendedor");
    expect(computeRecommendedPlan("retail", ["online_store"]).planCode).toBe("pro");
    expect(computeRecommendedPlan("heladeria", []).planCode).toBe("pro");
    expect(computeRecommendedPlan("retail", ["credits_suppliers"]).planCode).toBe("pro");
    expect(computeRecommendedPlan("restaurante", ["high_volume"]).planCode).toBe("empresarial");
  });
});
