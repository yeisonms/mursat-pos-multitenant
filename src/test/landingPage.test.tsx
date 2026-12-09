import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LandingPage from "@/pages/LandingPage";
import { SAAS_PLANS, getPlanMaxUsers, getRecommendedModulesForPlan } from "@/lib/themes";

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
    expect(esencialMods.usa_conciliacion_transferencias).toBe(true);
    expect(esencialMods.usa_pedidos_web).toBe(false);
    expect(esencialMods.usa_creditos).toBe(false);

    const proFoodMods = getRecommendedModulesForPlan("pro", "heladeria");
    expect(proFoodMods.usa_pedidos_web).toBe(true);
    expect(proFoodMods.usa_creditos).toBe(true);
    expect(proFoodMods.usa_recetas_insumos).toBe(true);
    expect(proFoodMods.usa_mesas).toBe(true);
  });

  it("renderiza hero, pestañas de industrias, planes actualizados y ciclos mensual/trimestral/anual", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Vende fácil/i);
    expect(screen.getByText("Plan Esencial")).toBeInTheDocument();
    expect(screen.getByText("Plan Pro")).toBeInTheDocument();
    expect(screen.getByText("Plan Empresarial")).toBeInTheDocument();

    // Cambiar de industria
    fireEvent.click(screen.getByRole("button", { name: /Restaurantes & Cafés/i }));
    expect(
      screen.getByText(/Salas, mesas, comandas en cocina y domicilios sin enredos/i)
    ).toBeInTheDocument();

    // Cambiar a facturación trimestral (-12%)
    fireEvent.click(screen.getByRole("button", { name: /Trimestral/i }));
    expect(screen.getAllByText(/Facturado trimestralmente/i).length).toBe(3);

    // Cambiar a facturación anual (-20%)
    fireEvent.click(screen.getByRole("button", { name: /Pago Anual/i }));
    expect(screen.getAllByText(/Facturado anualmente/i).length).toBe(3);
  });
});
