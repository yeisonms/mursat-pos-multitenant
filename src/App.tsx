import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import {
  ROUTE_ROLE_GROUPS,
  getDefaultRouteForRole,
  getAdminIndexRouteForRole,
} from "@/lib/roleAccess";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { hasRecoveryParamsInUrl } from "@/lib/passwordRecovery";
import { SupabaseSetupScreen } from "@/components/SupabaseSetupScreen";

import SuperadminLayout from "@/layouts/SuperadminLayout";
import SuperadminDashboardPage from "@/pages/superadmin/SuperadminDashboardPage";
import AdminLayout from "@/layouts/AdminLayout";
import RestaurantLayout from "@/layouts/RestaurantLayout";
import ProductsPage from "@/pages/admin/ProductsPage";
import CategoriesPage from "@/pages/admin/CategoriesPage";
import ModifiersPage from "@/pages/admin/ModifiersPage";
import TablesPage from "@/pages/admin/TablesPage";
import CounterPage from "@/pages/restaurant/CounterPage";
import TablesMapPage from "@/pages/restaurant/TablesMapPage";
import TableTakeOrderPage from "@/pages/restaurant/TableTakeOrderPage";
import SalesPage from "@/pages/restaurant/SalesPage";
import CustomersPage from "@/pages/admin/CustomersPage";
import CreditsPage from "@/pages/admin/CreditsPage";
import SuppliersPage from "@/pages/admin/SuppliersPage";
import DeliveryPage from "@/pages/restaurant/DeliveryPage";
import OnlineStoreSettingsPage from "@/pages/admin/OnlineStoreSettingsPage";
import TeamPage from "@/pages/admin/TeamPage";
import PrintersPage from "@/pages/admin/PrintersPage";
import GeneralSettingsPage from "@/pages/admin/GeneralSettingsPage";
import PaymentMethodsPage from "@/pages/admin/PaymentMethodsPage";
import RolePermissionsPage from "@/pages/admin/RolePermissionsPage";
import ExpensesPage from "@/pages/admin/ExpensesPage";
import SuppliesPage from "@/pages/admin/SuppliesPage";
import RecipesPage from "@/pages/admin/RecipesPage";
import UserGuidePage from "@/pages/admin/UserGuidePage";
import AuthPage from "@/pages/AuthPage";
import ResetPasswordPage from "@/pages/ResetPasswordPage";
import LandingPage from "@/pages/LandingPage";
import IndustryLandingPage from "@/pages/IndustryLandingPage";
import TransferYaPage from "@/pages/TransferYaPage";
import NotFound from "./pages/NotFound";
import { CartProvider } from "@/contexts/CartContext";
import StorePage from "@/pages/store/StorePage";
import QrHubPage from "@/pages/store/QrHubPage";
import TableDinerPage from "@/pages/store/TableDinerPage";
import CheckoutPage from "@/pages/store/CheckoutPage";
import { AudioAlertProvider } from "@/components/AudioAlertProvider";
import PrintListener from "@/components/PrintListener";
import { DeliveryNotificationListener } from "@/components/DeliveryNotificationListener";
import { TableRequestNotificationListener } from "@/components/TableRequestNotificationListener";

function RootEntry() {
  const { session, loading, isPasswordRecovery } = useAuth();
  if (
    isPasswordRecovery ||
    hasRecoveryParamsInUrl(window.location.search, window.location.hash)
  ) {
    return <Navigate to={`/reset-password${window.location.hash || ""}`} replace />;
  }
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="h-8 w-8 rounded-full border-2 border-[#0066FF] border-t-transparent animate-spin" />
      </div>
    );
  }
  if (!session) {
    return <LandingPage />;
  }
  return (
    <ProtectedRoute allowWithoutTenant>
      <RoleRedirect />
    </ProtectedRoute>
  );
}

function RoleRedirect() {
  const { role, tenantId, isSuperadmin, isSupportMode, modules, isPasswordRecovery } = useAuth();
  if (
    isPasswordRecovery ||
    hasRecoveryParamsInUrl(window.location.search, window.location.hash)
  ) {
    return <Navigate to="/reset-password" replace />;
  }
  if (isSuperadmin && !isSupportMode) {
    return <Navigate to="/superadmin" replace />;
  }
  if (!tenantId && role === "admin") {
    return <Navigate to="/superadmin" replace />;
  }
  return <Navigate to={getDefaultRouteForRole(role, modules)} replace />;
}

function AdminIndexRedirect() {
  const { role, tenantId, isSuperadmin, isSupportMode, modules } = useAuth();
  if (isSuperadmin && !isSupportMode) {
    return <Navigate to="/superadmin" replace />;
  }
  if (!tenantId && role === "admin") {
    return <Navigate to="/superadmin" replace />;
  }
  return <Navigate to={getAdminIndexRouteForRole(role, modules)} replace />;
}

const queryClient = new QueryClient();

const App = () => {
  if (!isSupabaseConfigured) {
    return <SupabaseSetupScreen />;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AuthProvider>
          <CartProvider>
            <BrowserRouter>
              <AudioAlertProvider>
                <PrintListener />
                <DeliveryNotificationListener />
                <TableRequestNotificationListener />
                <Routes>
                  {/* PORTAL 0: Landing Comercial Pública de Muvendi (/home, /pos/:slug, /transferya y / sin sesión) */}
                  <Route path="/home" element={<LandingPage />} />
                  <Route path="/pos/:slug" element={<IndustryLandingPage />} />
                  <Route path="/transferya" element={<TransferYaPage />} />

                  {/* PORTAL 3: Tienda Online, QR Único, Carta QR y App Comensal por Mesa */}
                  <Route path="/t/:slug" element={<StorePage />} />
                  <Route path="/t/:slug/inicio" element={<QrHubPage />} />
                  <Route path="/t/:slug/carta" element={<StorePage mode="qr" />} />
                  <Route path="/t/:slug/mesa/:tableToken" element={<TableDinerPage />} />
                  <Route path="/t/:slug/checkout" element={<CheckoutPage />} />
                  <Route path="/menu" element={<StorePage />} />
                  <Route path="/menu/checkout" element={<CheckoutPage />} />
                  <Route path="/inicio" element={<QrHubPage />} />
                  <Route path="/carta" element={<StorePage mode="qr" />} />

                  {/* PORTAL 2 (Login): Universal Comercios (/auth), Marca Blanca (/login/:slug), Consola (/admin-muvendi) y Recuperación */}
                  <Route path="/auth" element={<AuthPage mode="portal" />} />
                  <Route path="/admin-muvendi" element={<AuthPage mode="console" />} />
                  <Route path="/login/:slug" element={<AuthPage mode="portal" />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />

                  {/* PORTAL 1: Consola Master de Mursat Solutions (/superadmin) */}
                  <Route
                    path="/superadmin"
                    element={
                      <ProtectedRoute requireSuperadmin>
                        <SuperadminLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<SuperadminDashboardPage />} />
                  </Route>

                  <Route path="/" element={<RootEntry />} />

                  {/* PORTAL 2 (Operación de Tienda): aislado estrictamente al negocio activo */}
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute>
                        <AdminLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<AdminIndexRedirect />} />
                    <Route path="tenants" element={<Navigate to="/superadmin" replace />} />
                    <Route
                      path="products"
                      element={
                        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE}>
                          <ProductsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="categories"
                      element={
                        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE}>
                          <CategoriesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="modifiers"
                      element={
                        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE}>
                          <ModifiersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="insumos"
                      element={
                        <ProtectedRoute
                          allowedRoles={ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN}
                          requiredModule="usa_recetas_insumos"
                        >
                          <SuppliesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="recetas"
                      element={
                        <ProtectedRoute
                          allowedRoles={ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE}
                          requiredModule="usa_recetas_insumos"
                        >
                          <RecipesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="guia" element={<UserGuidePage />} />
                    <Route
                      path="tables"
                      element={
                        <ProtectedRoute
                          allowedRoles={ROUTE_ROLE_GROUPS.ADMIN_ONLY}
                          requiredModule="usa_mesas"
                        >
                          <TablesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="sales"
                      element={
                        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN}>
                          <SalesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="customers"
                      element={
                        <ProtectedRoute
                          allowedRoles={ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN}
                          requiredModule="usa_clientes"
                        >
                          <CustomersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="credits"
                      element={
                        <ProtectedRoute
                          allowedRoles={ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN}
                          requiredModule="usa_creditos"
                        >
                          <CreditsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="suppliers"
                      element={
                        <ProtectedRoute
                          allowedRoles={ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE}
                          requiredModule="usa_proveedores"
                        >
                          <SuppliersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="gastos"
                      element={
                        <ProtectedRoute
                          allowedRoles={ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN}
                          requiredModule="usa_finanzas_gastos"
                        >
                          <ExpensesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="online-store"
                      element={
                        <ProtectedRoute
                          allowedRoles={ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE}
                          requiredModule="usa_pedidos_web"
                        >
                          <OnlineStoreSettingsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="team"
                      element={
                        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.ADMIN_ONLY}>
                          <TeamPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="printers"
                      element={
                        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.ADMIN_ONLY}>
                          <PrintersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="payment-methods"
                      element={
                        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.ADMIN_ONLY}>
                          <PaymentMethodsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="settings"
                      element={
                        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.ADMIN_ONLY}>
                          <GeneralSettingsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="permissions"
                      element={
                        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.ADMIN_ONLY}>
                          <RolePermissionsPage />
                        </ProtectedRoute>
                      }
                    />
                  </Route>

                  <Route
                    path="/restaurant"
                    element={
                      <ProtectedRoute>
                        <RestaurantLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<Navigate to="counter" replace />} />
                    <Route path="counter" element={<CounterPage />} />
                    <Route path="counter/:orderId/take-order" element={<TableTakeOrderPage />} />
                    <Route
                      path="tables"
                      element={
                        <ProtectedRoute requiredModule="usa_mesas">
                          <TablesMapPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="tables/:orderId/take-order" element={<TableTakeOrderPage />} />
                    <Route
                      path="delivery"
                      element={
                        <ProtectedRoute requiredModule="usa_domicilios">
                          <DeliveryPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="delivery/:orderId/take-order" element={<TableTakeOrderPage />} />
                  </Route>
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </AudioAlertProvider>
            </BrowserRouter>
          </CartProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
