import { useState, useEffect, useRef } from "react";
import { useRestaurantInfo } from "@/hooks/useRestaurantInfo";
import { useProductImageUpload } from "@/hooks/useProductImage";
import { useAuth } from "@/contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  TENANT_THEME_PRESETS,
  applyTenantTheme,
  type TenantThemePreset,
} from "@/lib/themes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Save, Sliders, ExternalLink, ImageIcon, Upload, Trash2, Palette, Smartphone, KeyRound, BellRing, Volume2, Receipt } from "lucide-react";
import { toast } from "sonner";
import { ChangePasswordDialog } from "@/components/admin/ChangePasswordDialog";
import { resolveWaiterCallRoles } from "@/lib/waiterCalls";
import type { TenantModuleKey, TenantModules, WaiterCallNotifyRoles } from "@/types/database";

const MODULE_DESCRIPTIONS: {
  key: TenantModuleKey;
  title: string;
  description: string;
}[] = [
  {
    key: "usa_mesas",
    title: "Servicio a la Mesa (Salas y Mapa de Mesas)",
    description: "Actívalo para restaurantes y heladerías; desactívalo en comercios retail.",
  },
  {
    key: "usa_comandas_cocina",
    title: "Comandas en Cocina / Preparación",
    description:
      "Si está desactivado, el mostrador funciona como Caja Rápida Retail (cobro y cierre en 1 solo paso).",
  },
  {
    key: "usa_codigo_barras",
    title: "Lector de Código de Barras y SKU",
    description: "Habilita captura rápida con pistola láser + Enter para sumar productos al instante.",
  },
  {
    key: "usa_stock_directo",
    title: "Descuento de Stock Directo (1 a 1 por Producto)",
    description:
      "Ideal para cosméticos, artículos de fiesta y bebidas embotelladas con costo compra vs. venta.",
  },
  {
    key: "usa_recetas_insumos",
    title: "Recetas y Materias Primas (Insumos / Empaques)",
    description: "Descuenta conos, vasos, gramos, frutas o ingredientes automáticamente por receta.",
  },
  {
    key: "usa_domicilios",
    title: "Módulo de Domicilios y Repartidores",
    description: "Control de envíos, asignación de domiciliario y liquidación de turno.",
  },
  {
    key: "usa_pedidos_web",
    title: "Tienda Online / Catálogo Digital (/t/:slug)",
    description: "Habilita enlace público y código QR para recibir pedidos en línea.",
  },
  {
    key: "usa_finanzas_gastos",
    title: "Gastos Operativos y Estado de Resultados (P&G)",
    description: "Control de egresos, plantillas de gastos fijos y cálculo de utilidad neta.",
  },
  {
    key: "usa_clientes",
    title: "Directorio y Gestión de Clientes",
    description: "Administra clientes con teléfono WhatsApp, dirección habitual, filtros de calidad e historial de compras.",
  },
  {
    key: "usa_creditos",
    title: "Créditos y Cartera (Fiados y Abonos)",
    description: "Habilita cobros a crédito en caja (pago único o mixto), control de saldos, abonos en arqueo y recordatorios por WhatsApp.",
  },
  {
    key: "usa_proveedores",
    title: "Proveedores y Cuentas por Pagar",
    description: "Directorio inteligente de proveedores por producto/categoría, facturas pendientes, semáforo de vencimientos y control de pagos.",
  },
  {
    key: "usa_conciliacion_transferencias",
    title: "Conciliación de Transferencias (transferYA)",
    description: "Cruce automático 1 a 1 de pagos por Nequi/Daviplata/Banco usando el Merchant ID propio del negocio.",
  },
  {
    key: "auto_impresion_recibo",
    title: "Impresión Automática de Recibo al Cobrar",
    description: "Actívalo si entregas factura/tirilla en todas las ventas. Si lo apagas, no abre ventanas al cobrar y solo imprimes cuando el cliente la pida o desde Ventas.",
  },
  {
    key: "bloquear_venta_sin_stock",
    title: "Bloquear Venta sin Stock (Inventario Directo)",
    description: "Encendido (recomendado): impide vender más unidades de las disponibles en stock. Apagado: permite vender en negativo mostrando alerta visual al cajero.",
  },
  {
    key: "usa_control_empresarial",
    title: "Control Empresarial (Auditoría, Valorización y Turnos)",
    description: "Habilita la pestaña de Auditoría de anulaciones en Ventas, la valorización total de inventario en Productos y el comparativo por cajero en Arqueos (incluido en Plan Empresarial).",
  },
];

export default function GeneralSettingsPage() {
  const { info, isLoading, update, isUpdating } = useRestaurantInfo();
  const { upload: uploadImage, remove: removeImage, uploading: uploadingLogo } =
    useProductImageUpload();
  const { tenant, isSuperadmin, modules, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [savingTheme, setSavingTheme] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);
  const [transferyaMerchantId, setTransferyaMerchantId] = useState("");
  const [savingMerchantId, setSavingMerchantId] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  const [form, setForm] = useState({
    restaurant_name: "",
    nit: "",
    address: "",
    phone: "",
    tax_regime: "",
    pos_resolution: "",
    slogan: "",
    footer_message: "",
  });

  const [moduleDraft, setModuleDraft] = useState<TenantModules>(modules);
  const [savingModules, setSavingModules] = useState(false);
  const [waiterCallRoles, setWaiterCallRoles] = useState<WaiterCallNotifyRoles>(() =>
    resolveWaiterCallRoles(tenant?.settings)
  );
  const [savingWaiterRoles, setSavingWaiterRoles] = useState(false);

  useEffect(() => {
    setModuleDraft(modules);
  }, [modules]);

  useEffect(() => {
    setWaiterCallRoles(resolveWaiterCallRoles(tenant?.settings));
  }, [tenant?.settings]);

  useEffect(() => {
    setTransferyaMerchantId(tenant?.transferya_merchant_id ?? "");
  }, [tenant?.transferya_merchant_id]);

  useEffect(() => {
    if (info) {
      setForm({
        restaurant_name: info.restaurant_name ?? "",
        nit: info.nit ?? "",
        address: info.address ?? "",
        phone: info.phone ?? "",
        tax_regime: info.tax_regime ?? "",
        pos_resolution: info.pos_resolution ?? "",
        slogan: info.slogan ?? "",
        footer_message: info.footer_message ?? "",
      });
    }
  }, [info]);

  const handleSave = async () => {
    update(form as any);
    if (tenant && form.restaurant_name.trim() && form.restaurant_name.trim() !== tenant.name) {
      await supabase
        .from("tenants")
        .update({ name: form.restaurant_name.trim(), updated_at: new Date().toISOString() })
        .eq("id", tenant.id);
      await refreshProfile();
    }
  };

  const handleSaveModules = async () => {
    if (!tenant) return;
    setSavingModules(true);
    try {
      const { error } = await supabase
        .from("tenants")
        .update({
          active_modules: moduleDraft,
          updated_at: new Date().toISOString(),
        })
        .eq("id", tenant.id);
      if (error) throw error;
      if (moduleDraft.usa_creditos) {
        await supabase
          .from("payment_methods")
          .upsert(
            { tenant_id: tenant.id, name: "Crédito", is_active: true },
            { onConflict: "tenant_id,name" }
          );
      } else {
        await supabase
          .from("payment_methods")
          .update({ is_active: false })
          .eq("tenant_id", tenant.id)
          .ilike("name", "%cr%dito%");
      }
      qc.invalidateQueries({ queryKey: ["admin-payment-methods"] });
      qc.invalidateQueries({ queryKey: ["active-payment-methods"] });
      await refreshProfile();
      toast.success("Módulos del negocio actualizados", {
        description: "La interfaz se ha adaptado automáticamente a tu modo de operación.",
      });
    } catch (err: any) {
      toast.error(err?.message || "No se pudieron actualizar los módulos");
    } finally {
      setSavingModules(false);
    }
  };

  const handleSaveWaiterCallRoles = async () => {
    if (!tenant) return;
    setSavingWaiterRoles(true);
    try {
      const nextSettings = {
        ...(tenant.settings ?? {}),
        waiter_call_roles: waiterCallRoles,
      };
      const { error } = await supabase
        .from("tenants")
        .update({ settings: nextSettings as any, updated_at: new Date().toISOString() })
        .eq("id", tenant.id);
      if (error) throw error;
      await refreshProfile();
      toast.success("Preferencias de llamado a mesero guardadas");
    } catch (err: any) {
      toast.error(err?.message || "No se pudieron guardar las preferencias");
    } finally {
      setSavingWaiterRoles(false);
    }
  };

  const handleTestWaiterSound = () => {
    const audio = new Audio("/waiter-call.wav");
    audio.play().catch(() => {
      toast.error("El navegador bloqueó el audio. Intenta hacer clic de nuevo.");
    });
  };

  const currentLogoUrl = tenant?.logo_url || info?.logo_url || null;
  const currentTheme: TenantThemePreset =
    tenant?.theme_preset && tenant.theme_preset in TENANT_THEME_PRESETS
      ? (tenant.theme_preset as TenantThemePreset)
      : "mursat-indigo";

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !tenant) return;
    if (file.size > 3 * 1024 * 1024) {
      toast.error("El logo no puede pesar más de 3 MB.");
      return;
    }
    try {
      const previousUrl = currentLogoUrl;
      const newUrl = await uploadImage(file, `${tenant.id}/brand`);

      const { error: tenantErr } = await supabase
        .from("tenants")
        .update({ logo_url: newUrl, updated_at: new Date().toISOString() })
        .eq("id", tenant.id);
      if (tenantErr) throw tenantErr;

      update({ logo_url: newUrl } as any);
      if (previousUrl && previousUrl !== newUrl) {
        await removeImage(previousUrl).catch(() => {});
      }
      await refreshProfile();
      toast.success("Logo actualizado", {
        description: "Ya se muestra en tu barra superior, login, tienda pública y recibo 80mm.",
      });
    } catch (err: any) {
      toast.error(err?.message || "No se pudo subir el logo");
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const handleRemoveLogo = async () => {
    if (!tenant || !currentLogoUrl) return;
    setRemovingLogo(true);
    try {
      const previousUrl = currentLogoUrl;
      const { error: tenantErr } = await supabase
        .from("tenants")
        .update({ logo_url: null, updated_at: new Date().toISOString() })
        .eq("id", tenant.id);
      if (tenantErr) throw tenantErr;

      update({ logo_url: null } as any);
      await removeImage(previousUrl).catch(() => {});
      await refreshProfile();
      toast.success("Logo eliminado");
    } catch (err: any) {
      toast.error(err?.message || "No se pudo eliminar el logo");
    } finally {
      setRemovingLogo(false);
    }
  };

  const handleSelectTheme = async (preset: TenantThemePreset) => {
    if (!tenant || preset === currentTheme) return;
    applyTenantTheme(preset);
    setSavingTheme(true);
    try {
      const { error } = await supabase
        .from("tenants")
        .update({ theme_preset: preset, updated_at: new Date().toISOString() })
        .eq("id", tenant.id);
      if (error) throw error;
      if (moduleDraft.usa_creditos) {
        await supabase
          .from("payment_methods")
          .upsert(
            { tenant_id: tenant.id, name: "Crédito", is_active: true },
            { onConflict: "tenant_id,name" }
          );
      } else {
        await supabase
          .from("payment_methods")
          .update({ is_active: false })
          .eq("tenant_id", tenant.id)
          .ilike("name", "%cr%dito%");
      }
      qc.invalidateQueries({ queryKey: ["admin-payment-methods"] });
      qc.invalidateQueries({ queryKey: ["active-payment-methods"] });
      await refreshProfile();
      toast.success(`Paleta "${TENANT_THEME_PRESETS[preset].name}" aplicada`);
    } catch (err: any) {
      toast.error(err?.message || "No se pudo guardar el tema visual");
    } finally {
      setSavingTheme(false);
    }
  };

  const handleSaveMerchantId = async () => {
    if (!tenant) return;
    setSavingMerchantId(true);
    try {
      const cleanId = transferyaMerchantId.trim() || null;
      const updatePayload: Record<string, unknown> = {
        transferya_merchant_id: cleanId,
        updated_at: new Date().toISOString(),
      };
      if (cleanId && !modules.usa_conciliacion_transferencias) {
        updatePayload.active_modules = {
          ...(tenant.active_modules ?? {}),
          usa_conciliacion_transferencias: true,
        };
      }
      const { error } = await supabase
        .from("tenants")
        .update(updatePayload)
        .eq("id", tenant.id);
      if (error) {
        if (error.code === "23505") {
          throw new Error("Ese Merchant ID ya está asignado a otro negocio.");
        }
        if (error.code === "42703" || String(error.message).includes("transferya_merchant_id")) {
          throw new Error("Falta ejecutar 05_transferya_per_tenant.sql en Supabase.");
        }
        throw error;
      }
      await refreshProfile();
      toast.success(
        cleanId
          ? "Merchant ID de transferYA guardado para este negocio"
          : "Merchant ID de transferYA desvinculado"
      );
    } catch (err: any) {
      toast.error(err?.message || "No se pudo guardar el Merchant ID");
    } finally {
      setSavingMerchantId(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const publicUrl = tenant?.slug ? `${window.location.origin}/t/${tenant.slug}` : null;

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Configuración del Negocio</h1>
          <p className="text-sm text-muted-foreground">
            Identidad fiscal en tirillas POS y activación modular de funciones
          </p>
        </div>
        {tenant && (
          <Badge variant="outline" className="w-fit font-mono text-xs px-3 py-1">
            Slug: /t/{tenant.slug}
          </Badge>
        )}
      </div>

      {/* 1. Identidad Visual y Logo Propio */}
      {tenant && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">
                1
              </span>
              <Palette className="h-5 w-5 text-primary" />
              Identidad Visual y Logo del Negocio
            </CardTitle>
            <CardDescription>
              Tu logo se mostrará automáticamente en tu acceso privado (/login/{tenant.slug}), barra de navegación, catálogo web (/t/{tenant.slug}) y recibos 80mm.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-20 h-20 rounded-2xl border border-border bg-secondary/30 flex items-center justify-center overflow-hidden shrink-0">
                {currentLogoUrl ? (
                  <img
                    src={currentLogoUrl}
                    alt={tenant.name}
                    className="w-full h-full object-contain bg-white p-1.5"
                  />
                ) : (
                  <ImageIcon className="h-8 w-8 text-muted-foreground/40" />
                )}
              </div>

              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    {uploadingLogo ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    {currentLogoUrl ? "Cambiar Logo" : "Subir Logo"}
                  </Button>

                  {currentLogoUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={removingLogo || uploadingLogo}
                      onClick={handleRemoveLogo}
                      className="gap-1.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                    >
                      {removingLogo ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      Quitar
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Formatos PNG, JPG o WEBP (máx. 3 MB). Recomendado fondo blanco o transparente.
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-border/50">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Paleta de Marca del Sistema {savingTheme && "(Guardando...)"}
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {Object.values(TENANT_THEME_PRESETS).map((preset) => {
                  const selected = currentTheme === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={savingTheme}
                      onClick={() => handleSelectTheme(preset.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        selected
                          ? "border-primary ring-2 ring-primary/20 bg-primary/5"
                          : "border-border hover:bg-secondary/40"
                      }`}
                    >
                      <div
                        className="w-5 h-5 rounded-full mb-1.5 shadow-sm"
                        style={{ backgroundColor: preset.swatchHex }}
                      />
                      <p className="text-xs font-semibold text-foreground leading-tight">
                        {preset.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 2. Datos del Ticket / Factura */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">
              2
            </span>
            <Receipt className="h-5 w-5 text-primary" />
            Datos del Ticket / Factura
          </CardTitle>
          <CardDescription>
            Estos datos se imprimirán en los recibos de caja, controles de mesa y pre-cuentas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="restaurant_name">Nombre Comercial del Negocio</Label>
              <Input
                id="restaurant_name"
                value={form.restaurant_name}
                onChange={(e) => setForm((f) => ({ ...f, restaurant_name: e.target.value }))}
                placeholder="Ej: Cosméticos Luna / Delicias"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nit">NIT / RUT</Label>
              <Input
                id="nit"
                value={form.nit}
                onChange={(e) => setForm((f) => ({ ...f, nit: e.target.value }))}
                placeholder="900.123.456-7"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="address">Dirección</Label>
              <Input
                id="address"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Calle 123 #45-67"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono / WhatsApp</Label>
              <Input
                id="phone"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="300 123 4567"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="tax_regime">Régimen Tributario</Label>
              <Input
                id="tax_regime"
                value={form.tax_regime}
                onChange={(e) => setForm((f) => ({ ...f, tax_regime: e.target.value }))}
                placeholder="No responsable de IVA / Régimen Simple"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pos_resolution">Resolución Facturación / POS</Label>
              <Input
                id="pos_resolution"
                value={form.pos_resolution}
                onChange={(e) => setForm((f) => ({ ...f, pos_resolution: e.target.value }))}
                placeholder="Res. DIAN No. ..."
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="slogan">Slogan</Label>
            <Input
              id="slogan"
              value={form.slogan}
              onChange={(e) => setForm((f) => ({ ...f, slogan: e.target.value }))}
              placeholder="Ej: Belleza y estilo al mejor precio"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="footer_message">Mensaje de Pie de Ticket</Label>
            <Textarea
              id="footer_message"
              value={form.footer_message}
              onChange={(e) => setForm((f) => ({ ...f, footer_message: e.target.value }))}
              placeholder={"GRACIAS POR SU COMPRA\n¡VUELVA PRONTO!"}
              rows={3}
            />
          </div>

          <Button onClick={handleSave} disabled={isUpdating} className="w-full sm:w-auto">
            {isUpdating ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Guardar Datos Fiscales
          </Button>
        </CardContent>
      </Card>

      {/* 3. Seguridad de Acceso */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">
              3
            </span>
            <KeyRound className="h-5 w-5 text-primary" />
            Seguridad de Acceso
          </CardTitle>
          <CardDescription>
            Cambia tu contraseña actual o restablece claves de cajeros/vendedores desde Configuración → Equipo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="outline"
            onClick={() => setChangePasswordOpen(true)}
            className="gap-2"
          >
            <KeyRound className="h-4 w-4" />
            Cambiar Mi Contraseña
          </Button>
        </CardContent>
      </Card>

      <ChangePasswordDialog
        open={changePasswordOpen}
        onOpenChange={setChangePasswordOpen}
      />

      {/* 4. Alertas de Llamado a Mesero (App Comensal V2.0) */}
      {tenant && modules.usa_mesas && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">
                4
              </span>
              <BellRing className="h-5 w-5 text-primary" />
              Alertas de Llamado a Mesero (App Comensal)
            </CardTitle>
            <CardDescription>
              Elige qué roles recibirán la alerta visual y el sonido diferenciado cuando un comensal pulse &quot;Llamar al mesero&quot; desde el QR de su mesa.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-3">
                <div>
                  <Label htmlFor="wc-mesero" className="font-semibold">
                    Meseros
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Reciben sonido y tarjeta flotante en sus celulares/tablets para atender la mesa.
                  </p>
                </div>
                <Switch
                  id="wc-mesero"
                  checked={waiterCallRoles.mesero}
                  onCheckedChange={(v) => setWaiterCallRoles((prev) => ({ ...prev, mesero: v }))}
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-3">
                <div>
                  <Label htmlFor="wc-admin" className="font-semibold">
                    Administradores / Subadministradores
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Supervisan y pueden atender llamados desde cualquier pantalla del sistema.
                  </p>
                </div>
                <Switch
                  id="wc-admin"
                  checked={waiterCallRoles.admin}
                  onCheckedChange={(v) => setWaiterCallRoles((prev) => ({ ...prev, admin: v }))}
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-3">
                <div>
                  <Label htmlFor="wc-cajero" className="font-semibold">
                    Cajeros
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Actívalo si la caja también apoya la atención de mesas.
                  </p>
                </div>
                <Switch
                  id="wc-cajero"
                  checked={waiterCallRoles.cajero}
                  onCheckedChange={(v) => setWaiterCallRoles((prev) => ({ ...prev, cajero: v }))}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button onClick={handleSaveWaiterCallRoles} disabled={savingWaiterRoles} className="gap-2">
                {savingWaiterRoles ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Guardar preferencias
              </Button>
              <Button type="button" variant="outline" onClick={handleTestWaiterSound} className="gap-2">
                <Volume2 className="h-4 w-4" />
                Probar sonido
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Integración transferYA (Merchant ID independiente por negocio) */}
      {tenant && isSuperadmin && (
        <Card className="border-violet-200/80">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-violet-600" />
                Integración transferYA (Conciliación de Transferencias)
              </CardTitle>
              <div className="flex items-center gap-1.5">
                <Badge
                  variant="outline"
                  className="text-[11px] border-violet-300 bg-violet-50 text-violet-800"
                >
                  Solo Superadmin
                </Badge>
                <Badge
                  variant={tenant.transferya_merchant_id ? "default" : "secondary"}
                  className="text-xs"
                >
                  {tenant.transferya_merchant_id ? "Conectado" : "Sin vincular"}
                </Badge>
              </div>
            </div>
            <CardDescription>
              Vincula el <strong>Merchant ID</strong> propio de <strong>{tenant.name}</strong> en transferYA para cruzar únicamente las notificaciones bancarias de este negocio en <em>Ventas → Arqueos</em>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="transferya_merchant_id">Merchant ID de transferYA (UUID)</Label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  id="transferya_merchant_id"
                  value={transferyaMerchantId}
                  onChange={(e) => setTransferyaMerchantId(e.target.value)}
                  placeholder="Ej: 7ba727b7-5f0a-402c-ad47-e020a259e0c3"
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  onClick={handleSaveMerchantId}
                  disabled={savingMerchantId}
                  className="gap-2 shrink-0"
                >
                  {savingMerchantId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Guardar Merchant ID
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Aislamiento garantizado: cada comercio solo consulta dispositivos y pagos de su propio Merchant ID.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Módulos activables: editables por Mursat Solutions; vista informativa para el cliente */}
      {tenant && isSuperadmin && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Sliders className="h-5 w-5 text-primary" />
              Módulos y Modo de Operación
            </CardTitle>
            <CardDescription>
              Activa o desactiva módulos según el rubro del negocio (Restaurante, Heladería o Tienda Retail con lector de código de barras).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="divide-y divide-border/60">
              {MODULE_DESCRIPTIONS.map((item) => (
                <div
                  key={item.key}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  <Switch
                    checked={Boolean(moduleDraft[item.key])}
                    onCheckedChange={(checked) =>
                      setModuleDraft((prev) => ({
                        ...prev,
                        [item.key]: checked,
                        ...(item.key === "usa_creditos" && checked
                          ? { usa_clientes: true }
                          : {}),
                      }))
                    }
                  />
                </div>
              ))}
            </div>

            {publicUrl && moduleDraft.usa_pedidos_web && (
              <div className="rounded-xl bg-secondary/40 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground truncate">
                  Tienda pública activa: <strong className="text-foreground font-mono">{publicUrl}</strong>
                </span>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary font-semibold shrink-0 hover:underline"
                >
                  Abrir <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}

            <Button onClick={handleSaveModules} disabled={savingModules} className="gap-2">
              {savingModules ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Guardar Módulos
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
