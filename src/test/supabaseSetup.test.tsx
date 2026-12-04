import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { isValidSupabaseConfig } from "@/integrations/supabase/client";
import { SupabaseSetupScreen } from "@/components/SupabaseSetupScreen";

describe("Supabase initial setup", () => {
  it("rejects missing or placeholder credentials and accepts valid ones", () => {
    expect(isValidSupabaseConfig(undefined, undefined)).toBe(false);
    expect(isValidSupabaseConfig("https://tu-proyecto.supabase.co", "tu-anon-key")).toBe(false);
    expect(isValidSupabaseConfig("https://abcdefgh.supabase.co", "eyJhbGciOiJIUzI1NiJ9.test")).toBe(true);
  });

  it("renders setup instructions when Supabase is not configured", () => {
    render(<SupabaseSetupScreen />);
    expect(screen.getByText("Configuración inicial requerida")).toBeInTheDocument();
    expect(screen.getByText(/VITE_SUPABASE_URL/)).toBeInTheDocument();
  });
});
