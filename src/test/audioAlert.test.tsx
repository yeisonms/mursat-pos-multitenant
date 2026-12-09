import { describe, expect, it, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockUseOrders = vi.fn();
const mockOn = vi.fn();
const mockSubscribe = vi.fn();
const mockRemoveChannel = vi.fn();
const mockChannel = vi.fn();

let realtimeCallback: ((payload: any) => void) | null = null;

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u1", email: "admin@polar.com" },
    tenantId: "tenant-polar",
  }),
}));

vi.mock("@/hooks/useOrders", () => ({
  useOrders: (...args: any[]) => mockUseOrders(...args),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: (...args: any[]) => mockChannel(...args),
    removeChannel: (...args: any[]) => mockRemoveChannel(...args),
  },
}));

import { AudioAlertProvider } from "@/components/AudioAlertProvider";

describe("AudioAlertProvider background & Realtime multi-tenant alerts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    realtimeCallback = null;
    mockUseOrders.mockReturnValue({ data: [] });

    const channelObj = {
      on: (...args: any[]) => {
        mockOn(...args);
        realtimeCallback = args[2];
        return channelObj;
      },
      subscribe: () => {
        mockSubscribe();
        return channelObj;
      },
    };
    mockChannel.mockReturnValue(channelObj);
  });

  it("enables background polling and tenant-scoped Realtime subscription on POS routes", () => {
    const qc = new QueryClient();
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin/products"]}>
          <AudioAlertProvider>
            <div>POS Content</div>
          </AudioAlertProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(mockUseOrders).toHaveBeenCalledWith(["pendiente_online"], {
      refetchIntervalInBackground: true,
    });
    expect(mockChannel).toHaveBeenCalledWith("online-orders-audio-tenant-polar");
    expect(mockOn).toHaveBeenCalledWith(
      "postgres_changes",
      expect.objectContaining({
        table: "orders",
        filter: "tenant_id=eq.tenant-polar",
      }),
      expect.any(Function)
    );
    expect(mockSubscribe).toHaveBeenCalledTimes(1);

    // Event for another tenant must be ignored
    realtimeCallback?.({
      new: { tenant_id: "tenant-aura", status: "pendiente_online" },
      old: null,
    });
    expect(invalidateSpy).not.toHaveBeenCalled();

    // Event for the active tenant triggers instant invalidation
    realtimeCallback?.({
      new: { tenant_id: "tenant-polar", status: "pendiente_online" },
      old: null,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["orders", "tenant-polar"],
    });
  });

  it("skips background polling and Realtime on storefront, superadmin, and reset-password routes", () => {
    const qc = new QueryClient();

    for (const path of ["/t/heladeria-polar", "/superadmin", "/reset-password"]) {
      vi.clearAllMocks();
      mockUseOrders.mockReturnValue({ data: [] });

      render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[path]}>
            <AudioAlertProvider>
              <div>Non POS</div>
            </AudioAlertProvider>
          </MemoryRouter>
        </QueryClientProvider>
      );

      expect(mockUseOrders).toHaveBeenCalledWith([], {
        refetchIntervalInBackground: false,
      });
      expect(mockChannel).not.toHaveBeenCalled();
    }
  });
});
