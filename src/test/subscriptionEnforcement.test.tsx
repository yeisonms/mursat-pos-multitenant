import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ProtectedRoute from "@/components/ProtectedRoute";
import { SubscriptionNotice } from "@/components/SubscriptionNotice";
import {
  evaluateTenantSubscription,
  getTodayIsoInTimezone,
  diffCalendarDays,
  addDaysToIso,
  formatIsoDateEsCo,
  normalizeWhatsappPhone,
} from "@/lib/subscription";
import type { Tenant } from "@/types/database";

const mockAuthState = {
  session: { user: { id: "u-1" } } as any,
  user: { id: "u-1" } as any,
  loading: false,
  isActive: true,
  role: "admin" as string | null,
  tenantId: "t-1" as string | null,
  tenant: null as Tenant | null,
  isSuperadmin: false,
  isSupportMode: false,
  modules: {} as any,
  hasModule: () => true,
  profileLoading: false,
  refreshProfile: vi.fn(),
  signOut: vi.fn(),
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

function makeTenant(overrides: Partial<Tenant> = {}): Tenant {
  return {
    id: "t-1",
    name: "LOS 2 KRNALES",
    slug: "los-2-krnales",
    business_type: "restaurante",
    logo_url: null,
    contact_phone: "3001234567",
    contact_email: "admin@los2krnales.com",
    currency_code: "COP",
    locale: "es-CO",
    timezone: "America/Bogota",
    is_active: true,
    plan_code: "pro",
    subscription_status: "trial",
    subscription_ends_at: "2026-12-21",
    monthly_price: 89900,
    theme_preset: "amber-bistro",
    last_order_number: 1,
    active_modules: {},
    settings: null,
    ...overrides,
  };
}

describe("subscription helpers and evaluation rules", () => {
  it("computes timezone-safe Colombia dates without UTC day jump after 7pm COT", () => {
    // 2026-12-22T03:00:00Z = 2026-12-21 22:00:00 in America/Bogota (-05:00)
    const lateNightColombia = new Date("2026-12-22T03:00:00Z");
    expect(getTodayIsoInTimezone("America/Bogota", lateNightColombia)).toBe("2026-12-21");

    const ev = evaluateTenantSubscription(
      makeTenant({ subscription_status: "trial", subscription_ends_at: "2026-12-21" }),
      { now: lateNightColombia, role: "admin" }
    );
    expect(ev.isBlocked).toBe(false);
    expect(ev.phase).toBe("urgent");
    expect(ev.daysRemaining).toBe(0);
  });

  it("handles calendar arithmetic, formatting, and WhatsApp phone normalization", () => {
    expect(diffCalendarDays("2026-12-21", "2026-12-22")).toBe(1);
    expect(addDaysToIso("2026-12-21", 4)).toBe("2026-12-25");
    expect(formatIsoDateEsCo("2026-12-21")).toBe("21/12/2026");
    expect(normalizeWhatsappPhone("300 123 4567")).toBe("573001234567");
    expect(normalizeWhatsappPhone("+57 314-488-6484")).toBe("573144886484");
    expect(normalizeWhatsappPhone("")).toBeNull();
  });

  it("evaluates trial lifecycle with 0 grace days", () => {
    const now = new Date("2026-12-22T15:00:00Z"); // 2026-12-22 10:00 COT

    // 4 días restantes -> ok
    const ok = evaluateTenantSubscription(
      makeTenant({ subscription_status: "trial", subscription_ends_at: "2026-12-26" }),
      { now, role: "admin" }
    );
    expect(ok.phase).toBe("ok");
    expect(ok.isBlocked).toBe(false);
    expect(ok.showBannerToRole).toBe(false);
    expect(ok.showModalToRole).toBe(false);

    // 2..3 días restantes -> reminder solo para admin/subadmin
    const reminderAdmin = evaluateTenantSubscription(
      makeTenant({ subscription_status: "trial", subscription_ends_at: "2026-12-25" }),
      { now, role: "admin" }
    );
    expect(reminderAdmin.phase).toBe("reminder");
    expect(reminderAdmin.showBannerToRole).toBe(true);
    expect(reminderAdmin.showModalToRole).toBe(false);

    const reminderSubadmin = evaluateTenantSubscription(
      makeTenant({ subscription_status: "trial", subscription_ends_at: "2026-12-24" }),
      { now, role: "subadmin" }
    );
    expect(reminderSubadmin.showBannerToRole).toBe(true);

    const reminderCajero = evaluateTenantSubscription(
      makeTenant({ subscription_status: "trial", subscription_ends_at: "2026-12-25" }),
      { now, role: "cajero" }
    );
    expect(reminderCajero.phase).toBe("reminder");
    expect(reminderCajero.showBannerToRole).toBe(false);

    // 1 día restante -> urgent (banner + modal para todos los roles no superadmin)
    const tomorrow = evaluateTenantSubscription(
      makeTenant({ subscription_status: "trial", subscription_ends_at: "2026-12-23" }),
      { now, role: "mesero" }
    );
    expect(tomorrow.phase).toBe("urgent");
    expect(tomorrow.bannerTone).toBe("warning");
    expect(tomorrow.showBannerToRole).toBe(true);
    expect(tomorrow.showModalToRole).toBe(true);

    // 0 días restantes -> urgent rojo
    const today = evaluateTenantSubscription(
      makeTenant({ subscription_status: "trial", subscription_ends_at: "2026-12-22" }),
      { now, role: "cajero" }
    );
    expect(today.phase).toBe("urgent");
    expect(today.bannerTone).toBe("danger");
    expect(today.showBannerToRole).toBe(true);
    expect(today.showModalToRole).toBe(true);

    // 1 día vencido -> bloqueado automáticamente
    const expired = evaluateTenantSubscription(
      makeTenant({ subscription_status: "trial", subscription_ends_at: "2026-12-21" }),
      { now, role: "admin" }
    );
    expect(expired.phase).toBe("blocked");
    expect(expired.isBlocked).toBe(true);
    expect(expired.blockReason).toBe("trial_expired");
    expect(expired.daysOverdue).toBe(1);
    expect(expired.superadminNeedsAttention).toBe(true);
  });

  it("evaluates paid subscription lifecycle with 3 grace days", () => {
    const now = new Date("2026-12-22T15:00:00Z"); // 2026-12-22 COT

    // 4 días restantes -> reminder solo para managers
    const remAdmin = evaluateTenantSubscription(
      makeTenant({ subscription_status: "active", subscription_ends_at: "2026-12-26" }),
      { now, role: "admin" }
    );
    expect(remAdmin.phase).toBe("reminder");
    expect(remAdmin.showBannerToRole).toBe(true);
    expect(remAdmin.showModalToRole).toBe(false);

    const remMesero = evaluateTenantSubscription(
      makeTenant({ subscription_status: "active", subscription_ends_at: "2026-12-26" }),
      { now, role: "mesero" }
    );
    expect(remMesero.showBannerToRole).toBe(false);

    // 1 día restante y 0 días restantes -> urgent para todos
    const oneDay = evaluateTenantSubscription(
      makeTenant({ subscription_status: "active", subscription_ends_at: "2026-12-23" }),
      { now, role: "cajero" }
    );
    expect(oneDay.phase).toBe("urgent");
    expect(oneDay.showBannerToRole).toBe(true);
    expect(oneDay.showModalToRole).toBe(true);

    const dueToday = evaluateTenantSubscription(
      makeTenant({ subscription_status: "active", subscription_ends_at: "2026-12-22" }),
      { now, role: "cajero" }
    );
    expect(dueToday.phase).toBe("urgent");
    expect(dueToday.bannerTone).toBe("danger");

    // Vencido 1, 2, 3 días -> gracia (NO bloqueado)
    for (const [endsAt, expectedOverdue, expectedUntilBlock] of [
      ["2026-12-21", 1, 3],
      ["2026-12-20", 2, 2],
      ["2026-12-19", 3, 1],
    ] as const) {
      const ev = evaluateTenantSubscription(
        makeTenant({ subscription_status: "active", subscription_ends_at: endsAt }),
        { now, role: "cajero" }
      );
      expect(ev.phase).toBe("grace");
      expect(ev.isBlocked).toBe(false);
      expect(ev.daysOverdue).toBe(expectedOverdue);
      expect(ev.daysUntilBlock).toBe(expectedUntilBlock);
      expect(ev.cutoffDate).toBe(addDaysToIso(endsAt, 4));
      expect(ev.showBannerToRole).toBe(true);
      expect(ev.showModalToRole).toBe(true);
    }

    // Vencido 4 días -> bloqueado automáticamente
    const blocked = evaluateTenantSubscription(
      makeTenant({ subscription_status: "active", subscription_ends_at: "2026-12-18" }),
      { now, role: "admin" }
    );
    expect(blocked.phase).toBe("blocked");
    expect(blocked.isBlocked).toBe(true);
    expect(blocked.blockReason).toBe("subscription_expired");
    expect(blocked.superadminNeedsAttention).toBe(true);

    // past_due antes de corte -> grace; vencido 4 días -> blocked
    const pastDueBefore = evaluateTenantSubscription(
      makeTenant({ subscription_status: "past_due", subscription_ends_at: "2026-12-25" }),
      { now, role: "cajero" }
    );
    expect(pastDueBefore.phase).toBe("grace");
    expect(pastDueBefore.isBlocked).toBe(false);

    const pastDueExpired = evaluateTenantSubscription(
      makeTenant({ subscription_status: "past_due", subscription_ends_at: "2026-12-18" }),
      { now, role: "admin" }
    );
    expect(pastDueExpired.phase).toBe("blocked");
    expect(pastDueExpired.isBlocked).toBe(true);
    expect(pastDueExpired.blockReason).toBe("subscription_expired");
  });

  it("blocks manually suspended tenants regardless of expiration date", () => {
    const now = new Date("2026-12-22T15:00:00Z");
    const byStatus = evaluateTenantSubscription(
      makeTenant({ subscription_status: "suspended", subscription_ends_at: "2027-01-30" }),
      { now, role: "admin" }
    );
    expect(byStatus.isBlocked).toBe(true);
    expect(byStatus.blockReason).toBe("manual_suspended");

    const byActiveFlag = evaluateTenantSubscription(
      makeTenant({ is_active: false, subscription_status: "active", subscription_ends_at: "2027-01-30" }),
      { now, role: "admin" }
    );
    expect(byActiveFlag.isBlocked).toBe(true);
    expect(byActiveFlag.blockReason).toBe("manual_suspended");
  });
});

describe("ProtectedRoute and SubscriptionNotice integration", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T15:00:00Z"));
    localStorage.clear();
    sessionStorage.clear();
    mockAuthState.session = { user: { id: "u-1" } } as any;
    mockAuthState.loading = false;
    mockAuthState.profileLoading = false;
    mockAuthState.isActive = true;
    mockAuthState.role = "admin";
    mockAuthState.isSuperadmin = false;
    mockAuthState.refreshProfile = vi.fn();
    mockAuthState.signOut = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks expired trial tenant for normal admin with WhatsApp, verify, and logout CTAs", () => {
    mockAuthState.tenant = makeTenant({
      subscription_status: "trial",
      subscription_ends_at: "2026-12-21",
    });

    render(
      <MemoryRouter>
        <ProtectedRoute>
          <div>Contenido POS</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.queryByText("Contenido POS")).not.toBeInTheDocument();
    expect(screen.getByText("Tu período de prueba finalizó")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Activar mi plan por WhatsApp/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ya pagué, verificar acceso/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cerrar sesión/i })).toBeInTheDocument();
  });

  it("allows superadmin in support mode to enter an expired trial tenant", () => {
    mockAuthState.isSuperadmin = true;
    mockAuthState.tenant = makeTenant({
      subscription_status: "trial",
      subscription_ends_at: "2026-12-21",
    });

    render(
      <MemoryRouter>
        <ProtectedRoute>
          <div>Contenido POS</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText("Contenido POS")).toBeInTheDocument();
  });

  it("allows paid tenant in grace period day 2 but blocks on day 4 overdue", () => {
    mockAuthState.tenant = makeTenant({
      subscription_status: "active",
      subscription_ends_at: "2026-12-20", // 2 días vencido (en gracia)
    });

    const { rerender } = render(
      <MemoryRouter>
        <ProtectedRoute>
          <div>Contenido POS</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText("Contenido POS")).toBeInTheDocument();

    mockAuthState.tenant = makeTenant({
      subscription_status: "active",
      subscription_ends_at: "2026-12-18", // 4 días vencido (bloqueado)
    });

    rerender(
      <MemoryRouter>
        <ProtectedRoute>
          <div>Contenido POS</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.queryByText("Contenido POS")).not.toBeInTheDocument();
    expect(screen.getByText(/Suscripción vencida/i)).toBeInTheDocument();
  });

  it("shows soft reminder banner only to admin/subadmin and hides it from cajero", () => {
    mockAuthState.tenant = makeTenant({
      subscription_status: "trial",
      subscription_ends_at: "2026-12-25", // 3 días restantes
    });
    mockAuthState.role = "admin";

    const { rerender } = render(<SubscriptionNotice />);
    expect(screen.getByText(/Te quedan 3 días de prueba gratis/i)).toBeInTheDocument();

    mockAuthState.role = "cajero";
    rerender(<SubscriptionNotice />);
    expect(screen.queryByText(/Te quedan 3 días de prueba gratis/i)).not.toBeInTheDocument();
  });

  it("shows persistent banner and dismissible daily modal for urgent trial warning", () => {
    mockAuthState.tenant = makeTenant({
      subscription_status: "trial",
      subscription_ends_at: "2026-12-23", // vence mañana
    });
    mockAuthState.role = "cajero";

    render(<SubscriptionNotice />);

    // Modal abierto + banner visible
    expect(screen.getAllByText(/Tu prueba gratis vence mañana/i).length).toBeGreaterThanOrEqual(2);

    const ackButton = screen.getByRole("button", { name: /Entendido, continuar operando/i });
    fireEvent.click(ackButton);

    // Modal cerrado, banner persistente sigue visible
    expect(screen.queryByRole("button", { name: /Entendido, continuar operando/i })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText(/Tu prueba gratis vence mañana/i)).toBeInTheDocument();
  });
});
