import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  buildPasswordResetRedirectUrl,
  hasRecoveryParamsInUrl,
  parseRecoveryErrorFromUrl,
  validateNewPasswordPair,
  mapAuthRecoveryError,
} from "@/lib/passwordRecovery";

const mockUpdateUser = vi.fn();
const mockSignOut = vi.fn();
const mockClearPasswordRecovery = vi.fn();

let mockAuthState: any = {
  session: { user: { id: "user-1", email: "cliente@heladeriapolar.com" } },
  user: { id: "user-1", email: "cliente@heladeriapolar.com" },
  loading: false,
  clearPasswordRecovery: mockClearPasswordRecovery,
  signOut: mockSignOut,
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      updateUser: (...args: any[]) => mockUpdateUser(...args),
      verifyOtp: vi.fn(),
      getSession: vi.fn(),
      exchangeCodeForSession: vi.fn(),
    },
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    })),
  },
}));

vi.mock("@/hooks/useOrders", () => ({
  useOrders: () => ({ data: [] }),
}));

import { AudioAlertProvider } from "@/components/AudioAlertProvider";
import ResetPasswordPage from "@/pages/ResetPasswordPage";

describe("passwordRecovery helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockAuthState = {
      session: { user: { id: "user-1", email: "cliente@heladeriapolar.com" } },
      user: { id: "user-1", email: "cliente@heladeriapolar.com" },
      tenantId: "tenant-polar",
      loading: false,
      clearPasswordRecovery: mockClearPasswordRecovery,
      signOut: mockSignOut,
    };
  });

  it("builds white-label redirect URL preserving tenant slug when provided", () => {
    expect(buildPasswordResetRedirectUrl("https://pos.mursat.com/", "Aura-Cosmeticos")).toBe(
      "https://pos.mursat.com/reset-password?slug=aura-cosmeticos"
    );
    expect(buildPasswordResetRedirectUrl("https://pos.mursat.com", null)).toBe(
      "https://pos.mursat.com/reset-password"
    );
  });

  it("detects Supabase recovery params in both query string and hash", () => {
    expect(hasRecoveryParamsInUrl("?type=recovery&token_hash=abc", "")).toBe(true);
    expect(hasRecoveryParamsInUrl("", "#access_token=jwt&type=recovery")).toBe(true);
    expect(hasRecoveryParamsInUrl("?forgot=1", "")).toBe(false);
  });

  it("parses expired and invalid recovery link errors into Spanish messages", () => {
    expect(
      parseRecoveryErrorFromUrl("", "#error=access_denied&error_code=otp_expired")
    ).toContain("expiró");
    expect(
      parseRecoveryErrorFromUrl("?error=invalid_request", "")
    ).toContain("no es válido");
    expect(parseRecoveryErrorFromUrl("", "")).toBeNull();
  });

  it("validates matching passwords with minimum length of 6 characters", () => {
    expect(validateNewPasswordPair("12345", "12345")).toContain("6 caracteres");
    expect(validateNewPasswordPair("abcdef", "abcdeg")).toContain("no coinciden");
    expect(validateNewPasswordPair("Mursat2026!", "Mursat2026!")).toBeNull();
  });

  it("maps Supabase rate limit and password errors cleanly", () => {
    expect(mapAuthRecoveryError("over_email_send_rate_limit")).toContain("SMTP");
    expect(mapAuthRecoveryError("New password should be different from the old password")).toContain(
      "diferente"
    );
  });

  it("redirects cleanly to branded login with confirmation and never flashes invalid-link error", async () => {
    mockUpdateUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    function LoginLandingProbe() {
      const loc = useLocation();
      return <div data-testid="login-landing">{`${loc.pathname}${loc.search}`}</div>;
    }

    const renderTree = () => (
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/reset-password?slug=heladeria-polar"]}>
          <AudioAlertProvider>
            <div data-testid="sibling-placeholder" />
            <Routes>
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/login/:slug" element={<LoginLandingProbe />} />
            </Routes>
          </AudioAlertProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const { rerender } = render(renderTree());

    mockSignOut.mockImplementation(async () => {
      mockAuthState = {
        ...mockAuthState,
        session: null,
        user: null,
        tenantId: null,
      };
      rerender(renderTree());
    });

    const newPwd = await screen.findByLabelText("Nueva Contraseña");
    const confirmPwd = await screen.findByLabelText("Confirmar Nueva Contraseña");
    fireEvent.change(newPwd, { target: { value: "NuevaClave2026" } });
    fireEvent.change(confirmPwd, { target: { value: "NuevaClave2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar Nueva Contraseña" }));

    await waitFor(() => {
      expect(mockUpdateUser).toHaveBeenCalledWith({ password: "NuevaClave2026" });
      expect(screen.getByTestId("login-landing")).toHaveTextContent(
        "/login/heladeria-polar?passwordUpdated=1"
      );
    });
    expect(
      screen.queryByText(/El enlace de recuperación no es válido/i)
    ).not.toBeInTheDocument();
  });
});
