import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LandingPage from "@/pages/LandingPage";

describe("LandingPage comercial de Muvendi", () => {
  it("renderiza hero, pestañas de industrias, planes sincronizados y switch mensual/anual", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Vende fácil/i);
    expect(screen.getByText("Plan Emprendedor")).toBeInTheDocument();
    expect(screen.getByText("Plan Profesional")).toBeInTheDocument();
    expect(screen.getByText("Plan Empresarial")).toBeInTheDocument();

    // Cambiar de industria
    fireEvent.click(screen.getByRole("button", { name: /Restaurantes & Cafés/i }));
    expect(
      screen.getByText(/Salas, mesas, comandas en cocina y domicilios sin enredos/i)
    ).toBeInTheDocument();

    // Cambiar a facturación anual (-15%)
    fireEvent.click(screen.getByRole("button", { name: /Pago Anual/i }));
    expect(screen.getAllByText(/Facturado anualmente/i).length).toBe(3);
  });
});
