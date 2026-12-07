import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  Plus,
  CheckCircle2,
  ArrowRightLeft,
  ExternalLink,
  Loader2,
  ScanBarcode,
  UtensilsCrossed,
  IceCreamCone,
  Sparkles,
  Power,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import type { Tenant, TenantBusinessType } from "@/types/database";

function slugifyName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const BUSINESS_TYPE_META: Record<
  TenantBusinessType,
  { label: string; presetHint: string; icon: typeof Building2 }
> = {
  retail: {
    label: "Retail / Cosméticos / Fiestas",
    presetHint: "Activa Código de Barras + Stock Directo 1 a 1 + Caja Rápida en 1 paso + Finanzas.",
    icon: ScanBarcode,
  },
  heladeria: {
    label: "Heladería / Frutería",
    presetHint: "Activa Mesas + Comandas + Recetas e Insumos + Tienda Online + Finanzas.",
    icon: IceCreamCone,
  },
  restaurante: {
    label: "Restaurante / Cafetería",
    presetHint: "Activa Mesas + Comandas Cocina + Recetas e Insumos + Domicilios + Finanzas.",
    icon: UtensilsCrossed,
  },
  mixto: {
    label: "Negocio Mixto (Todos los módulos)",
    presetHint: "Activa tanto Recetas/Mesas como Código de Barras y Stock Directo.",
    icon: Sparkles,
  },
};

export default function TenantsPage() {
  const { tenantId, isSuperadmin, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  const [form, setForm] = useState<{
    name: string;
    slug: string;
    slugEdited: boolean;
    business_type: TenantBusinessType;
    nit: string;
    phone: string;
    address: string;
    admin_name: string;
    admin_email: string;
    admin_password: string;
  }>({
    name: "",
    slug: "",
    slugEdited: false,
    business_type: "retail",
    nit: "",
    phone: "",
    address: "",
    admin_name: "",
    admin_email: "",
    admin_password: "",
  });

  const { data: tenants = [], isLoading } = useQuery<Tenant[]>({
    queryKey: ["tenants-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Tenant[];
    },
  });

  const isFirstBootstrap = !isLoading && tenants.length === 0 && !tenantId;

  const handleNameChange = (name: string) => {
    setForm((prev) => ({
      ...prev,
      name,
      slug: prev.slugEdited ? prev.slug : slugifyName(name),
    }));
  };

  const handleCreateTenant = async () => {
    const cleanName = form.name.trim();
    const cleanSlug = slugifyName(form.slug);
    if (!cleanName || !cleanSlug) {
      toast.error("Ingresa el nombre y el identificador URL (slug) del negocio.");
      return;
    }

    setCreating(true);
    try {
      // 1. Crear negocio + perfil fiscal + métodos de pago + rubros de gasto en 1 llamada atómica
      const { data: newTenantId, error: rpcErr } = await supabase.rpc("onboard_new_tenant", {
        p_name: cleanName,
        p_slug: cleanSlug,
        p_business_type: form.business_type,
        p_admin_user_id: null,
        p_nit: form.nit.trim(),
        p_phone: form.phone.trim(),
        p_address: form.address.trim(),
      });

      if (rpcErr) throw rpcErr;

      // 2. Si indicaron correo y clave para el Administrador del cliente, crearlo vía Edge Function
      if (form.admin_email.trim() && form.admin_password.length >= 6) {
        const {
          data: { session: activeSession },
        } = await supabase.auth.getSession();
        const { data: fnData, error: fnErr } = await supabase.functions.invoke("create-user", {
          body: {
            tenant_id: newTenantId,
            email: form.admin_email.trim().toLowerCase(),
            password: form.admin_password,
            full_name: form.admin_name.trim() || `Admin ${cleanName}`,
            role: "admin",
            is_active: true,
          },
          headers: activeSession?.access_token
            ? { Authorization: `Bearer ${activeSession.access_token}` }
            : undefined,
        });

        if (fnErr || (fnData && fnData.error)) {
          toast.warning(
            `Negocio "${cleanName}" creado, pero no se pudo crear el usuario automáticamente: ${
              fnData?.error || fnErr?.message
            }`
          );
        }
      }

      await refreshProfile();
      qc.invalidateQueries({ queryKey: ["tenants-all"] });

      toast.success(`Negocio "${cleanName}" creado exitosamente`, {
        description: `Tienda online lista en /t/${cleanSlug}`,
      });

      setCreateOpen(false);
      setForm({
        name: "",
        slug: "",
        slugEdited: false,
        business_type: "retail",
        nit: "",
        phone: "",
        address: "",
        admin_name: "",
        admin_email: "",
        admin_password: "",
      });

      if (isFirstBootstrap) {
        navigate("/admin/products");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error al dar de alta el negocio");
    } finally {
      setCreating(false);
    }
  };

  const handleSwitchTenant = async (target: Tenant) => {
    setSwitchingId(target.id);
    try {
      const { error } = await supabase.rpc("switch_active_tenant", {
        p_tenant_id: target.id,
      });
      if (error) throw error;
      qc.clear();
      await refreshProfile();
      toast.success(`Operando ahora como: ${target.name}`);
      navigate("/admin/products");
    } catch (err: any) {
      toast.error(err?.message || "No se pudo cambiar de negocio");
    } finally {
      setSwitchingId(null);
    }
  };

  const handleToggleActive = async (target: Tenant) => {
    try {
      const { error } = await supabase
        .from("tenants")
        .update({ is_active: !target.is_active, updated_at: new Date().toISOString() })
        .eq("id", target.id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["tenants-all"] });
      await refreshProfile();
      toast.success(
        !target.is_active
          ? `Negocio "${target.name}" reactivado`
          : `Negocio "${target.name}" pausado`
      );
    } catch (err: any) {
      toast.error(err?.message || "Error cambiando estado del negocio");
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" />
            Negocios / Clientes Multi-Tenant
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Da de alta nuevos comercios en segundos con sus módulos preconfigurados y datos 100% aislados.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="rounded-xl gap-2 shadow-premium">
          <Plus className="h-4 w-4" />
          Nuevo Cliente / Negocio
        </Button>
      </div>

      {isFirstBootstrap && (
        <Card className="border-primary/40 bg-pastel-pink/30">
          <CardHeader>
            <CardTitle className="text-lg">¡Bienvenido a tu núcleo Multi-Tenant!</CardTitle>
            <CardDescription>
              Aún no hay ningún negocio creado en esta base de datos. Haz clic en{" "}
              <strong>Nuevo Cliente / Negocio</strong> para crear tu primer establecimiento y quedarás asignado como Superadministrador de la plataforma.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tenants.map((t) => {
            const meta = BUSINESS_TYPE_META[t.business_type] || BUSINESS_TYPE_META.restaurante;
            const Icon = meta.icon;
            const isCurrent = t.id === tenantId;
            const mods = (t.active_modules || {}) as Record<string, boolean>;

            return (
              <Card
                key={t.id}
                className={`transition-all ${
                  isCurrent ? "border-primary ring-2 ring-primary/15" : "border-border/70"
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-pastel-pink/60 text-primary flex items-center justify-center shrink-0">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="text-base font-bold truncate flex items-center gap-2">
                          {t.name}
                          {isCurrent && (
                            <Badge className="text-[10px] px-2 py-0">En sesión</Badge>
                          )}
                        </CardTitle>
                        <CardDescription className="font-mono text-xs">
                          /t/{t.slug} · {meta.label}
                        </CardDescription>
                      </div>
                    </div>
                    <Badge variant={t.is_active ? "secondary" : "destructive"}>
                      {t.is_active ? "Activo" : "Pausado"}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-1.5">
                    {mods.usa_codigo_barras && (
                      <Badge variant="outline" className="text-[11px]">
                        Código Barras
                      </Badge>
                    )}
                    {mods.usa_stock_directo && (
                      <Badge variant="outline" className="text-[11px]">
                        Stock Directo
                      </Badge>
                    )}
                    {mods.usa_mesas && (
                      <Badge variant="outline" className="text-[11px]">
                        Mesas
                      </Badge>
                    )}
                    {mods.usa_recetas_insumos && (
                      <Badge variant="outline" className="text-[11px]">
                        Recetas
                      </Badge>
                    )}
                    {mods.usa_pedidos_web && (
                      <Badge variant="outline" className="text-[11px]">
                        Tienda Web
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
                    <a
                      href={`/t/${t.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-primary font-medium inline-flex items-center gap-1 hover:underline"
                    >
                      Ver tienda <ExternalLink className="h-3 w-3" />
                    </a>

                    <div className="flex items-center gap-2">
                      {isSuperadmin && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleToggleActive(t)}
                          className="h-8 text-xs gap-1"
                        >
                          <Power className="h-3.5 w-3.5" />
                          {t.is_active ? "Pausar" : "Activar"}
                        </Button>
                      )}
                      {!isCurrent && isSuperadmin && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={switchingId === t.id}
                          onClick={() => handleSwitchTenant(t)}
                          className="h-8 text-xs gap-1.5"
                        >
                          {switchingId === t.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                          )}
                          Operar negocio
                        </Button>
                      )}
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Seleccionado
                        </span>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Onboarding Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Onboarding Rápido de Nuevo Cliente</DialogTitle>
            <DialogDescription>
              Crea el negocio con sus módulos preconfigurados, métodos de pago, categorías de gasto y (opcionalmente) su usuario Administrador.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label>Tipo de Negocio (Rubro) *</Label>
              <Select
                value={form.business_type}
                onValueChange={(v: TenantBusinessType) =>
                  setForm((f) => ({ ...f, business_type: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="retail">
                    Retail (Cosméticos / Fiestas / Tienda con Código de Barras)
                  </SelectItem>
                  <SelectItem value="heladeria">Heladería / Frutería</SelectItem>
                  <SelectItem value="restaurante">Restaurante / Cafetería</SelectItem>
                  <SelectItem value="mixto">Mixto (Todos los módulos activos)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">
                {BUSINESS_TYPE_META[form.business_type].presetHint}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Nombre del Negocio *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Ej: Cosméticos Luna"
                />
              </div>
              <div>
                <Label>Identificador URL (Slug) *</Label>
                <Input
                  value={form.slug}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      slug: slugifyName(e.target.value),
                      slugEdited: true,
                    }))
                  }
                  placeholder="cosmeticos-luna"
                  className="font-mono text-xs"
                />
                {form.slug && (
                  <p className="text-[11px] text-primary mt-0.5 font-mono">
                    /t/{form.slug}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>NIT / Documento</Label>
                <Input
                  value={form.nit}
                  onChange={(e) => setForm((f) => ({ ...f, nit: e.target.value }))}
                  placeholder="Opcional"
                />
              </div>
              <div>
                <Label>Teléfono / WhatsApp</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="300 000 0000"
                />
              </div>
            </div>

            <div>
              <Label>Dirección del Local</Label>
              <Input
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Dirección comercial"
              />
            </div>

            {!isFirstBootstrap && (
              <div className="rounded-xl border border-border p-3.5 space-y-3 bg-secondary/20">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Usuario Administrador del Cliente (Opcional)
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Si llenas correo y contraseña, se creará automáticamente su acceso aislado a este negocio.
                  </p>
                </div>
                <Input
                  placeholder="Nombre del dueño / administrador"
                  value={form.admin_name}
                  onChange={(e) => setForm((f) => ({ ...f, admin_name: e.target.value }))}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    type="email"
                    placeholder="correo@cliente.com"
                    value={form.admin_email}
                    onChange={(e) => setForm((f) => ({ ...f, admin_email: e.target.value }))}
                  />
                  <Input
                    type="password"
                    placeholder="Contraseña (mín. 6)"
                    value={form.admin_password}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, admin_password: e.target.value }))
                    }
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreateTenant} disabled={creating}>
              {creating && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Crear Negocio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

