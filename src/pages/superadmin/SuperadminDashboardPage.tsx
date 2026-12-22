import { useState, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  Plus,
  Search,
  Settings2,
  Share2,
  Headphones,
  ExternalLink,
  Copy,
  Check,
  Loader2,
  ScanBarcode,
  UtensilsCrossed,
  IceCreamCone,
  Sparkles,
  Users,
  CreditCard,
  AlertTriangle,
  TrendingUp,
  UserPlus,
  MessageCircle,
  Calendar,
  Upload,
  Trash2,
  ImageIcon,
  KeyRound,
} from "lucide-react";
import { ResetUserPasswordDialog, type TargetPasswordUser } from "@/components/admin/ResetUserPasswordDialog";
import { supabase } from "@/integrations/supabase/client";
import { copyToClipboard, isValidEmail, extractEdgeFunctionError } from "@/lib/utils";
import { useAuth, resolveTenantModules } from "@/contexts/AuthContext";
import { useProductImageUpload } from "@/hooks/useProductImage";
import {
  SAAS_PLANS,
  SUBSCRIPTION_STATUS_META,
  TENANT_THEME_PRESETS,
  getPlanMaxUsers,
  getRecommendedModulesForPlan,
  type PlanCode,
  type SubscriptionStatus,
  type TenantThemePreset,
} from "@/lib/themes";
import {
  addDaysToIso,
  buildSuperadminPaymentReminderMessage,
  buildSuperadminPaymentReminderUrl,
  diffCalendarDays,
  evaluateTenantSubscription,
  getTodayIsoInTimezone,
} from "@/lib/subscription";
import { ROLE_LABELS } from "@/lib/roleAccess";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { BRAND } from "@/config/brand";
import type {
  Tenant,
  TenantBusinessType,
  TenantModuleKey,
  TenantModules,
} from "@/types/database";

function slugifyName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function addDaysIso(days: number): string {
  return addDaysToIso(getTodayIsoInTimezone(), days);
}

const BUSINESS_TYPE_META: Record<
  TenantBusinessType,
  {
    label: string;
    presetHint: string;
    defaultTheme: TenantThemePreset;
    icon: typeof Building2;
  }
> = {
  retail: {
    label: "Retail / Cosméticos / Fiestas",
    presetHint: "Código de Barras + Stock Directo 1 a 1 + Caja Rápida en 1 paso + Finanzas.",
    defaultTheme: "rose-beauty",
    icon: ScanBarcode,
  },
  heladeria: {
    label: "Heladería / Frutería",
    presetHint: "Mesas + Comandas + Recetas e Insumos + Tienda Online + Finanzas.",
    defaultTheme: "rose-beauty",
    icon: IceCreamCone,
  },
  restaurante: {
    label: "Restaurante / Cafetería",
    presetHint: "Mesas + Comandas Cocina + Recetas e Insumos + Domicilios + Finanzas.",
    defaultTheme: "amber-bistro",
    icon: UtensilsCrossed,
  },
  mixto: {
    label: "Negocio Mixto (Todos los módulos)",
    presetHint: "Combina Recetas/Mesas con Código de Barras y Stock Directo.",
    defaultTheme: "mursat-indigo",
    icon: Sparkles,
  },
};

const MODULE_OPTIONS: { key: TenantModuleKey; label: string; hint: string }[] = [
  {
    key: "usa_codigo_barras",
    label: "Lector Código de Barras / SKU",
    hint: "Captura rápida láser + Enter en mostrador",
  },
  {
    key: "usa_stock_directo",
    label: "Stock Directo 1 a 1 (Retail)",
    hint: "Descuenta unidades del producto con costo compra vs. venta",
  },
  {
    key: "usa_comandas_cocina",
    label: "Comandas de Cocina (2 pasos)",
    hint: "Apágalo en Retail para cobrar y cerrar en 1 solo paso",
  },
  {
    key: "usa_mesas",
    label: "Mapa de Salas y Mesas",
    hint: "Atención en mesa, traslado y división de cuenta",
  },
  {
    key: "usa_recetas_insumos",
    label: "Recetas y Materias Primas",
    hint: "Descuenta gramos, conos, vasos o ingredientes por receta",
  },
  {
    key: "usa_domicilios",
    label: "Domicilios y Repartidores",
    hint: "Despacho y cuadre de domiciliarios",
  },
  {
    key: "usa_pedidos_web",
    label: "Tienda Online Pública (/t/:slug)",
    hint: "Catálogo web y código QR para clientes finales",
  },
  {
    key: "usa_finanzas_gastos",
    label: "Gastos y Rentabilidad (P&G)",
    hint: "Control de egresos, gastos fijos y estado de resultados",
  },
  {
    key: "usa_clientes",
    label: "Directorio y Gestión de Clientes",
    hint: "Ficha de clientes con teléfono WhatsApp, dirección habitual e historial de compras",
  },
  {
    key: "usa_creditos",
    label: "Créditos y Cartera (Fiados y Abonos)",
    hint: "Ventas a crédito en caja (único o mixto), abonos en arqueo y cobro por WhatsApp",
  },
  {
    key: "usa_proveedores",
    label: "Proveedores y Cuentas por Pagar",
    hint: "Directorio por producto/rubro (ej. lociones, sandalias), facturas por pagar, vencimientos y abonos",
  },
  {
    key: "usa_conciliacion_transferencias",
    label: "Conciliación Automática (transferYA)",
    hint: "Cruza 1 a 1 pagos Nequi/Daviplata/Banco con el Merchant ID propio del negocio",
  },
  {
    key: "auto_impresion_recibo",
    label: "Imprimir Recibo Automáticamente al Cobrar",
    hint: "Enciéndelo solo si el negocio entrega tirilla en todas las ventas; apagado evita ventanas emergentes y permite imprimir bajo demanda",
  },
  {
    key: "bloquear_venta_sin_stock",
    label: "Bloquear Venta sin Stock (Inventario Directo)",
    hint: "Encendido impide vender más unidades de las disponibles; apagado permite vender con advertencia de stock negativo",
  },
  {
    key: "usa_control_empresarial",
    label: "Control Empresarial (Auditoría, Valorización y Turnos)",
    hint: "Activa la pestaña de Auditoría de anulaciones, la valorización de inventario ($ CPP vs. venta) y el comparativo de arqueos por cajero",
  },
];

interface TenantUserRow {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  is_active: boolean;
  last_sign_in_at: string | null;
  created_at: string;
}

export default function SuperadminDashboardPage() {
  const { refreshProfile } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [mainView, setMainView] = useState<"clients" | "plans">("clients");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modal de creación de nuevo negocio
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState<{
    name: string;
    slug: string;
    slugEdited: boolean;
    business_type: TenantBusinessType;
    plan_code: PlanCode;
    monthly_price: number;
    subscription_status: SubscriptionStatus;
    subscription_ends_at: string;
    theme_preset: TenantThemePreset;
    nit: string;
    phone: string;
    address: string;
    owner_notes: string;
    admin_name: string;
    admin_email: string;
    admin_password: string;
  }>({
    name: "",
    slug: "",
    slugEdited: false,
    business_type: "retail",
    plan_code: "pro",
    monthly_price: SAAS_PLANS.pro.suggestedMonthlyCop,
    subscription_status: "active",
    subscription_ends_at: addDaysIso(30),
    theme_preset: "rose-beauty",
    nit: "",
    phone: "",
    address: "",
    owner_notes: "",
    admin_name: "",
    admin_email: "",
    admin_password: "",
  });

  // Modal de administración integral de un negocio existente
  const [managedTenant, setManagedTenant] = useState<Tenant | null>(null);
  const [manageTab, setManageTab] = useState<"billing" | "modules" | "users" | "share">("billing");
  const [savingManage, setSavingManage] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Últimas credenciales creadas en esta sesión para pre-llenar el mensaje de WhatsApp
  const [recentCredentials, setRecentCredentials] = useState<
    Record<string, { email: string; password: string }>
  >({});

  // Estado editable del negocio seleccionado en Manage Dialog
  const [editPlan, setEditPlan] = useState<PlanCode>("pro");
  const [editPrice, setEditPrice] = useState<number>(SAAS_PLANS.pro.suggestedMonthlyCop);
  const [editSubStatus, setEditSubStatus] = useState<SubscriptionStatus>("active");
  const [editEndsAt, setEditEndsAt] = useState<string>("");
  const [editNotes, setEditNotes] = useState<string>("");
  const [editName, setEditName] = useState<string>("");
  const [editPhone, setEditPhone] = useState<string>("");
  const [editLogoUrl, setEditLogoUrl] = useState<string | null>(null);
  const [editTransferyaMerchantId, setEditTransferyaMerchantId] = useState<string>("");
  const [editTheme, setEditTheme] = useState<TenantThemePreset>("mursat-indigo");
  const [editModules, setEditModules] = useState<TenantModules>(resolveTenantModules(null));
  const superLogoInputRef = useRef<HTMLInputElement>(null);
  const { upload: uploadLogoFile, remove: removeLogoFile, uploading: uploadingTenantLogo } =
    useProductImageUpload();

  // Estado para crear usuario dentro de un negocio existente
  const [newUserForm, setNewUserForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "admin",
  });
  const [creatingUser, setCreatingUser] = useState(false);
  const [resetTargetUser, setResetTargetUser] = useState<TargetPasswordUser | null>(null);

  const { data: tenants = [], isLoading } = useQuery<Tenant[]>({
    queryKey: ["superadmin-tenants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenants")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Tenant[];
    },
  });

  // Usuarios del negocio actualmente abierto en el modal de gestión
  const {
    data: tenantUsersResult,
    isLoading: loadingTenantUsers,
    refetch: refetchTenantUsers,
  } = useQuery<{ users: TenantUserRow[]; rpcMissing: boolean }>({
    queryKey: ["superadmin-tenant-users", managedTenant?.id],
    enabled: !!managedTenant?.id,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_tenant_users_superadmin", {
        p_tenant_id: managedTenant!.id,
      });
      if (error) {
        if (error.code === "PGRST202" || String(error.message).includes("get_tenant_users_superadmin")) {
          return { users: [], rpcMissing: true };
        }
        throw error;
      }
      return { users: (data ?? []) as TenantUserRow[], rpcMissing: false };
    },
  });

  const openManageDialog = (
    t: Tenant,
    initialTab: "billing" | "modules" | "users" | "share" = "billing"
  ) => {
    const status: SubscriptionStatus = t.subscription_status
      ? t.subscription_status
      : t.is_active
      ? "active"
      : "suspended";
    const plan = (t.plan_code in SAAS_PLANS ? t.plan_code : "pro") as PlanCode;
    const theme = (t.theme_preset && t.theme_preset in TENANT_THEME_PRESETS
      ? t.theme_preset
      : "mursat-indigo") as TenantThemePreset;

    setManagedTenant(t);
    setManageTab(initialTab);
    setEditPlan(plan);
    setEditPrice(Number(t.monthly_price ?? SAAS_PLANS[plan].suggestedMonthlyCop));
    setEditSubStatus(status);
    setEditEndsAt(t.subscription_ends_at || addDaysIso(30));
    setEditNotes(t.owner_notes || "");
    setEditName(t.name);
    setEditPhone(t.contact_phone || "");
    setEditLogoUrl(t.logo_url || null);
    setEditTransferyaMerchantId(t.transferya_merchant_id || "");
    setEditTheme(theme);
    setEditModules(resolveTenantModules(t.active_modules));
  };

  // KPIs ejecutivos de Mursat Solutions
  const kpis = useMemo(() => {
    let activeCount = 0;
    let trialCount = 0;
    let alertCount = 0;
    let mrr = 0;

    for (const t of tenants) {
      const subEval = evaluateTenantSubscription(t);
      const st = subEval.rawStatus;
      const price = Number(t.monthly_price ?? SAAS_PLANS.pro.suggestedMonthlyCop);

      if (st === "active" && t.is_active !== false) {
        mrr += price;
        if (!subEval.isBlocked) {
          activeCount++;
        }
      } else if (st === "trial" && !subEval.isBlocked) {
        trialCount++;
      }

      if (subEval.superadminNeedsAttention) {
        alertCount++;
      }
    }

    return {
      total: tenants.length,
      activeCount,
      trialCount,
      alertCount,
      mrr,
    };
  }, [tenants]);

  const filteredTenants = useMemo(() => {
    return tenants.filter((t) => {
      const subEval = evaluateTenantSubscription(t);
      const st = subEval.rawStatus;
      if (statusFilter === "alerts") {
        if (!subEval.superadminNeedsAttention) return false;
      } else if (statusFilter !== "all" && st !== statusFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          (t.contact_phone && t.contact_phone.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [tenants, statusFilter, search]);

  const copyText = async (key: string, text: string, label = "Copiado al portapapeles") => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      toast.success(label);
      setTimeout(() => setCopiedKey(null), 2000);
    } else {
      toast.error("No se pudo copiar");
    }
  };

  const handleCreateTenant = async () => {
    const cleanName = createForm.name.trim();
    const cleanSlug = slugifyName(createForm.slug);
    if (!cleanName || !cleanSlug) {
      toast.error("El nombre del negocio y su identificador URL (slug) son obligatorios.");
      return;
    }

    setCreating(true);
    try {
      // Intentar versión extendida (SQL 03); respaldo automático a versión SQL 02 si aún no han corrido 03
      let newTenantId: string | null = null;
      const { data: extData, error: extErr } = await supabase.rpc("onboard_new_tenant", {
        p_name: cleanName,
        p_slug: cleanSlug,
        p_business_type: createForm.business_type,
        p_admin_user_id: null,
        p_nit: createForm.nit.trim(),
        p_phone: createForm.phone.trim(),
        p_address: createForm.address.trim(),
        p_plan_code: createForm.plan_code,
        p_monthly_price: Number(createForm.monthly_price) || 0,
        p_subscription_status: createForm.subscription_status,
        p_subscription_ends_at: createForm.subscription_ends_at || null,
        p_theme_preset: createForm.theme_preset,
        p_owner_notes: createForm.owner_notes.trim() || null,
      });

      if (extErr && extErr.code === "PGRST202") {
        const { data: baseData, error: baseErr } = await supabase.rpc("onboard_new_tenant", {
          p_name: cleanName,
          p_slug: cleanSlug,
          p_business_type: createForm.business_type,
          p_admin_user_id: null,
          p_nit: createForm.nit.trim(),
          p_phone: createForm.phone.trim(),
          p_address: createForm.address.trim(),
        });
        if (baseErr) throw baseErr;
        newTenantId = baseData as string;
      } else if (extErr) {
        throw extErr;
      } else {
        newTenantId = extData as string;
      }

      // Aplicar los módulos recomendados exactos del plan contratado (Esencial / Pro / Empresarial)
      if (newTenantId) {
        const presetModules = getRecommendedModulesForPlan(
          createForm.plan_code,
          createForm.business_type
        );
        await supabase
          .from("tenants")
          .update({
            active_modules: presetModules,
            updated_at: new Date().toISOString(),
          })
          .eq("id", newTenantId);
        if (presetModules.usa_creditos) {
          await supabase
            .from("payment_methods")
            .upsert(
              { tenant_id: newTenantId, name: "Crédito", is_active: true },
              { onConflict: "tenant_id,name" }
            );
        }
      }

      // Crear usuario Administrador del cliente si completaron correo y contraseña
      let createdCreds: { email: string; password: string } | null = null;
      if (createForm.admin_email.trim() && createForm.admin_password.length >= 6 && newTenantId) {
        const {
          data: { session: activeSession },
        } = await supabase.auth.getSession();
        const emailClean = createForm.admin_email.trim().toLowerCase();
        if (!isValidEmail(emailClean)) {
          toast.warning(
            `Negocio creado, pero el correo "${emailClean}" no es válido (revisa puntos y @). Crea el usuario luego en Gestionar → Usuarios.`
          );
        } else {
          const { data: fnData, error: fnErr } = await supabase.functions.invoke("create-user", {
            body: {
              tenant_id: newTenantId,
              email: emailClean,
              password: createForm.admin_password,
              full_name: createForm.admin_name.trim() || `Admin ${cleanName}`,
              role: "admin",
              is_active: true,
            },
            headers: activeSession?.access_token
              ? { Authorization: `Bearer ${activeSession.access_token}` }
              : undefined,
          });

          if (fnErr || fnData?.error) {
            const realMsg = await extractEdgeFunctionError(
              fnErr,
              fnData,
              "No se pudo crear el usuario"
            );
            toast.warning(`Negocio creado, pero hubo un error creando el usuario: ${realMsg}`);
          } else {
            createdCreds = { email: emailClean, password: createForm.admin_password };
            setRecentCredentials((prev) => ({
              ...prev,
              [newTenantId!]: createdCreds!,
            }));
          }
        }
      }

      await refreshProfile();
      const { data: refreshedList } = await supabase
        .from("tenants")
        .select("*")
        .order("created_at", { ascending: false });
      qc.setQueryData(["superadmin-tenants"], refreshedList ?? []);

      toast.success(`Negocio "${cleanName}" creado correctamente`);
      setCreateOpen(false);

      // Abrir automáticamente la ficha en la pestaña "Enviar Acceso" para copiar el link al cliente
      const createdRow = (refreshedList as Tenant[] | null)?.find((r) => r.id === newTenantId);
      if (createdRow) {
        openManageDialog(createdRow, "share");
      }

      setCreateForm({
        name: "",
        slug: "",
        slugEdited: false,
        business_type: "retail",
        plan_code: "pro",
        monthly_price: SAAS_PLANS.pro.suggestedMonthlyCop,
        subscription_status: "active",
        subscription_ends_at: addDaysIso(30),
        theme_preset: "rose-beauty",
        nit: "",
        phone: "",
        address: "",
        owner_notes: "",
        admin_name: "",
        admin_email: "",
        admin_password: "",
      });
    } catch (err: any) {
      toast.error(err?.message || "No se pudo crear el negocio");
    } finally {
      setCreating(false);
    }
  };

  const handleSaveManagedTenant = async () => {
    if (!managedTenant) return;
    setSavingManage(true);
    try {
      const nextIsActive = editSubStatus !== "suspended";
      const cleanMerchantId = editTransferyaMerchantId.trim() || null;
      const payloadFull = {
        name: editName.trim() || managedTenant.name,
        contact_phone: editPhone.trim() || null,
        logo_url: editLogoUrl,
        transferya_merchant_id: cleanMerchantId,
        plan_code: editPlan,
        monthly_price: Number(editPrice) || 0,
        subscription_status: editSubStatus,
        subscription_ends_at: editEndsAt || null,
        theme_preset: editTheme,
        owner_notes: editNotes.trim() || null,
        is_active: nextIsActive,
        active_modules: editModules,
        updated_at: new Date().toISOString(),
      };

      const { data: updated, error } = await supabase
        .from("tenants")
        .update(payloadFull)
        .eq("id", managedTenant.id)
        .select()
        .single();

      if (error) {
        if (error.code === "23505" && String(error.message).includes("transferya_merchant_id")) {
          throw new Error("Ese Merchant ID de transferYA ya está asignado a otro negocio.");
        }
        // Respaldo si falta correr 03 o 05 en Supabase
        if (
          error.code === "PGRST204" ||
          error.code === "42703" ||
          String(error.message).includes("subscription_status") ||
          String(error.message).includes("transferya_merchant_id")
        ) {
          const { data: fallbackUpd, error: fallbackErr } = await supabase
            .from("tenants")
            .update({
              name: editName.trim() || managedTenant.name,
              contact_phone: editPhone.trim() || null,
              logo_url: editLogoUrl,
              plan_code: editPlan,
              is_active: nextIsActive,
              active_modules: editModules,
              updated_at: new Date().toISOString(),
            })
            .eq("id", managedTenant.id)
            .select()
            .single();
          if (fallbackErr) throw fallbackErr;
          setManagedTenant(fallbackUpd as Tenant);
          toast.warning(
            "Cambios base guardados. Ejecuta 05_transferya_per_tenant.sql en Supabase para guardar el Merchant ID de transferYA."
          );
        } else {
          throw error;
        }
      } else if (updated) {
        setManagedTenant(updated as Tenant);
        if (editModules.usa_creditos) {
          await supabase
            .from("payment_methods")
            .upsert(
              { tenant_id: managedTenant.id, name: "Crédito", is_active: true },
              { onConflict: "tenant_id,name" }
            );
        } else {
          await supabase
            .from("payment_methods")
            .update({ is_active: false })
            .eq("tenant_id", managedTenant.id)
            .ilike("name", "%cr%dito%");
        }
        qc.invalidateQueries({ queryKey: ["admin-payment-methods"] });
        qc.invalidateQueries({ queryKey: ["active-payment-methods"] });
        toast.success(`Configuración de "${editName}" actualizada`);
      }

      qc.invalidateQueries({ queryKey: ["superadmin-tenants"] });
      await refreshProfile();
    } catch (err: any) {
      toast.error(err?.message || "Error guardando cambios del cliente");
    } finally {
      setSavingManage(false);
    }
  };

  const handleCreateUserForManagedTenant = async () => {
    if (!managedTenant) return;
    const email = newUserForm.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      toast.error("El correo no tiene un formato válido (verifica que no tenga comas ni espacios, ej. usuario@gmail.com).");
      return;
    }
    if (newUserForm.password.length < 6) {
      toast.error("La contraseña debe tener mínimo 6 caracteres.");
      return;
    }

    setCreatingUser(true);
    try {
      const {
        data: { session: activeSession },
      } = await supabase.auth.getSession();

      const { data: fnData, error: fnErr } = await supabase.functions.invoke("create-user", {
        body: {
          tenant_id: managedTenant.id,
          email,
          password: newUserForm.password,
          full_name: newUserForm.full_name.trim() || `Admin ${managedTenant.name}`,
          role: newUserForm.role,
          is_active: true,
        },
        headers: activeSession?.access_token
          ? { Authorization: `Bearer ${activeSession.access_token}` }
          : undefined,
      });

      if (fnErr || fnData?.error) {
        const realMsg = await extractEdgeFunctionError(
          fnErr,
          fnData,
          "No se pudo crear el usuario"
        );
        throw new Error(realMsg);
      }

      setRecentCredentials((prev) => ({
        ...prev,
        [managedTenant.id]: { email, password: newUserForm.password },
      }));

      setNewUserForm({ full_name: "", email: "", password: "", role: "admin" });
      await refetchTenantUsers();
      toast.success(`Usuario ${email} creado en "${managedTenant.name}"`, {
        description: "Ve a la pestaña 'Enviar Acceso' para copiar la invitación lista para WhatsApp.",
      });
    } catch (err: any) {
      toast.error(err?.message || "Error al crear el usuario");
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleTenantUserActive = async (u: TenantUserRow) => {
    try {
      const { error } = await supabase.rpc("update_tenant_user_superadmin", {
        p_user_id: u.id,
        p_role: u.role,
        p_is_active: !u.is_active,
        p_full_name: u.full_name,
      });
      if (error) throw error;
      await refetchTenantUsers();
      toast.success(!u.is_active ? "Usuario activado" : "Usuario desactivado");
    } catch (err: any) {
      toast.error(err?.message || "Error actualizando usuario");
    }
  };

  const handleEnterSupportMode = async (target: Tenant) => {
    setSwitchingId(target.id);
    try {
      const { error } = await supabase.rpc("switch_active_tenant", {
        p_tenant_id: target.id,
      });
      if (error) throw error;
      qc.clear();
      await refreshProfile();
      toast.success(`Modo Soporte activado en: ${target.name}`);
      navigate("/admin/products");
    } catch (err: any) {
      toast.error(err?.message || "No se pudo iniciar Modo Soporte");
    } finally {
      setSwitchingId(null);
    }
  };

  // Construir mensaje listo para WhatsApp del negocio seleccionado
  const buildWhatsappMessage = (t: Tenant): string => {
    const loginUrl = `${window.location.origin}/login/${t.slug}`;
    const storeUrl = `${window.location.origin}/t/${t.slug}`;
    const creds = recentCredentials[t.id];
    const firstAdminEmail = creds?.email || tenantUsersResult?.users?.[0]?.email || "(correo asignado)";
    const passLine = creds?.password
      ? `🔑 Contraseña temporal: ${creds.password}`
      : `🔑 Contraseña: (la asignada por soporte)`;

    return [
      `¡Hola! 👋 Tu sistema *${t.name}* ya está activo en *${BRAND.productName}*.`,
      ``,
      `🖥️ *Enlace de Ingreso (Administración y Caja):*`,
      loginUrl,
      ``,
      `👤 Usuario: ${firstAdminEmail}`,
      passLine,
      ``,
      `🛍️ *Tu Catálogo Público / Pedidos en Línea:*`,
      storeUrl,
      ``,
      `Cualquier duda estamos atentos desde soporte de *${BRAND.productName}*.`,
    ].join("\n");
  };

  return (
    <div className="space-y-8">
      {/* Encabezado Ejecutivo */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Torre de Control Multi-Tenant
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Crea negocios clientes, controla sus planes y módulos, asígnales su administrador y envíales su enlace exclusivo.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-slate-200/80 p-1">
            <button
              type="button"
              onClick={() => setMainView("clients")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                mainView === "clients"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Negocios ({tenants.length})
            </button>
            <button
              type="button"
              onClick={() => setMainView("plans")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                mainView === "plans"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Planes Base (3)
            </button>
          </div>

          <Button
            onClick={() => setCreateOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl gap-2 shadow-md shadow-indigo-600/20"
          >
            <Plus className="h-4 w-4" />
            Nuevo Negocio Cliente
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-slate-200/90 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Negocios Registrados
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.total}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {kpis.activeCount} activos · {kpis.trialCount} en prueba
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Building2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Ingreso Mensual (MRR)
              </p>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                ${kpis.mrr.toLocaleString("es-CO")}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Suma de suscripciones activas</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Alertas / Renovaciones
              </p>
              <p className="text-2xl font-extrabold text-amber-600 mt-1">{kpis.alertCount}</p>
              <p className="text-xs text-slate-500 mt-0.5">Vencidos, por vencer (≤5d) o suspendidos</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 shadow-sm">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Planes Configurados
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">3 Niveles</p>
              <p className="text-xs text-slate-500 mt-0.5">Emprendedor · Pro · Empresarial</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <CreditCard className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* VISTA 2: CATÁLOGO DE PLANES COMERCIALES */}
      {mainView === "plans" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {(Object.values(SAAS_PLANS) as (typeof SAAS_PLANS)[PlanCode][]).map((plan) => {
            const countInPlan = tenants.filter(
              (t) => (t.plan_code || "pro") === plan.code
            ).length;
            const isHighlighted = plan.code === "pro";

            return (
              <Card
                key={plan.code}
                className={`border ${
                  isHighlighted
                    ? "border-indigo-500 ring-2 ring-indigo-500/15"
                    : "border-slate-200"
                }`}
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg font-bold text-slate-900">
                      {plan.name}
                    </CardTitle>
                    <Badge variant="secondary">{countInPlan} cliente(s)</Badge>
                  </div>
                  <div className="pt-2">
                    <span className="text-3xl font-extrabold text-slate-900">
                      ${plan.suggestedMonthlyCop.toLocaleString("es-CO")}
                    </span>
                    <span className="text-xs text-slate-500"> / mes sugerido</span>
                  </div>
                  <CardDescription className="pt-1">{plan.tagline}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {plan.features.map((f) => (
                    <div key={f} className="flex items-start gap-2 text-xs text-slate-700">
                      <Check className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </div>
                  ))}
                  <p className="text-[11px] text-slate-400 pt-3 border-t border-slate-100">
                    Nota: Al asignar este plan a un cliente puedes personalizar libremente su tarifa mensual y encender/apagar módulos individuales.
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        /* VISTA 1: DIRECTORIO Y GESTIÓN DE CLIENTES */
        <div className="space-y-4">
          {/* Filtros */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Buscar negocio por nombre, slug o teléfono..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-10 bg-slate-50 border-slate-200"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: "all", label: "Todos" },
                { id: "alerts", label: "Por vencer / Vencidos" },
                { id: "active", label: "Activos" },
                { id: "trial", label: "En Prueba" },
                { id: "past_due", label: "Pago Pendiente" },
                { id: "suspended", label: "Suspendidos" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    statusFilter === tab.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
            </div>
          ) : filteredTenants.length === 0 ? (
            <Card className="border-dashed border-2 border-slate-300 bg-white">
              <CardContent className="py-14 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                  <Building2 className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  {tenants.length === 0
                    ? "Crea tu primer negocio cliente"
                    : "Sin resultados para este filtro"}
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Cada negocio que registres tendrá su propio inventario, usuarios, numeración de facturas, tema de marca y enlace `/login/:slug`.
                </p>
                {tenants.length === 0 && (
                  <Button
                    onClick={() => setCreateOpen(true)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white mt-2 gap-2"
                  >
                    <Plus className="h-4 w-4" />
                    Dar de Alta Primer Cliente
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredTenants.map((t) => {
                const rubroMeta =
                  BUSINESS_TYPE_META[t.business_type] || BUSINESS_TYPE_META.restaurante;
                const RubroIcon = rubroMeta.icon;
                const subEval = evaluateTenantSubscription(t);
                const st = subEval.rawStatus;
                const statusMeta = SUBSCRIPTION_STATUS_META[st];
                const reminderUrl = subEval.superadminNeedsAttention
                  ? buildSuperadminPaymentReminderUrl(t, subEval)
                  : null;
                const reminderMsg = subEval.superadminNeedsAttention
                  ? buildSuperadminPaymentReminderMessage(t, subEval)
                  : "";
                const shortBadgeClass =
                  subEval.isBlocked ||
                  subEval.phase === "grace" ||
                  subEval.bannerTone === "danger"
                    ? "bg-red-500/15 text-red-700 border-red-500/30"
                    : "bg-amber-500/15 text-amber-700 border-amber-500/30";
                const planKey = (t.plan_code in SAAS_PLANS ? t.plan_code : "pro") as PlanCode;
                const planDef = SAAS_PLANS[planKey];
                const themeDef =
                  TENANT_THEME_PRESETS[
                    (t.theme_preset && t.theme_preset in TENANT_THEME_PRESETS
                      ? t.theme_preset
                      : "mursat-indigo") as TenantThemePreset
                  ];
                const price = Number(t.monthly_price ?? planDef.suggestedMonthlyCop);
                const mods = resolveTenantModules(t.active_modules);

                return (
                  <Card
                    key={t.id}
                    className="border-slate-200/90 bg-white hover:shadow-md transition-all overflow-hidden"
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
                            style={{ backgroundColor: themeDef.swatchHex }}
                            title={`Tema: ${themeDef.name}`}
                          >
                            <RubroIcon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <CardTitle className="text-base font-bold text-slate-900 truncate">
                              {t.name}
                            </CardTitle>
                            <CardDescription className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="font-mono text-slate-700">/login/{t.slug}</span>
                              <span>·</span>
                              <span>{rubroMeta.label}</span>
                            </CardDescription>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <Badge variant="outline" className={`shrink-0 ${statusMeta.badgeClass}`}>
                            {statusMeta.label}
                          </Badge>
                          {subEval.shortBadge && subEval.shortBadge !== statusMeta.label && (
                            <Badge variant="outline" className={`text-[10px] px-2 py-0.5 ${shortBadgeClass}`}>
                              {subEval.shortBadge}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      {subEval.isBlocked && st !== "suspended" && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-700 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>Bloqueo automático activo — el cliente no puede ingresar</span>
                        </div>
                      )}
                      {/* Fila comercial: Plan + Precio + Vencimiento */}
                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                            Plan
                          </span>
                          <span className="font-bold text-slate-800">{planDef.name}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                            Mensualidad
                          </span>
                          <span className="font-bold text-slate-800">
                            ${price.toLocaleString("es-CO")}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                            Próximo corte
                          </span>
                          <span className="font-semibold text-slate-700">
                            {t.subscription_ends_at || "Sin fecha"}
                          </span>
                        </div>
                      </div>

                      {/* Módulos activos resumidos */}
                      <div className="flex flex-wrap gap-1.5">
                        {mods.usa_codigo_barras && (
                          <Badge variant="secondary" className="text-[11px] bg-slate-100 text-slate-700">
                            Código Barras
                          </Badge>
                        )}
                        {mods.usa_stock_directo && (
                          <Badge variant="secondary" className="text-[11px] bg-slate-100 text-slate-700">
                            Stock Directo
                          </Badge>
                        )}
                        {mods.usa_mesas && (
                          <Badge variant="secondary" className="text-[11px] bg-slate-100 text-slate-700">
                            Mesas
                          </Badge>
                        )}
                        {mods.usa_recetas_insumos && (
                          <Badge variant="secondary" className="text-[11px] bg-slate-100 text-slate-700">
                            Recetas
                          </Badge>
                        )}
                        {mods.usa_pedidos_web && (
                          <Badge variant="secondary" className="text-[11px] bg-slate-100 text-slate-700">
                            Tienda /t/{t.slug}
                          </Badge>
                        )}
                      </div>

                      {/* Acciones claras del negocio */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openManageDialog(t, "billing")}
                            className="h-8 text-xs gap-1.5 border-slate-200"
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                            Gestionar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openManageDialog(t, "users")}
                            className="h-8 text-xs gap-1.5 border-slate-200"
                          >
                            <Users className="h-3.5 w-3.5" />
                            Usuarios
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openManageDialog(t, "share")}
                            className="h-8 text-xs gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            Enviar Acceso
                          </Button>
                          {subEval.superadminNeedsAttention &&
                            (reminderUrl ? (
                              <Button
                                size="sm"
                                variant="outline"
                                asChild
                                className="h-8 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                              >
                                <a href={reminderUrl} target="_blank" rel="noreferrer">
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  {subEval.isTrial ? "Recordar" : "Cobrar"}
                                </a>
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  copyText(
                                    `remind-${t.id}`,
                                    reminderMsg,
                                    "Recordatorio de pago copiado"
                                  )
                                }
                                className="h-8 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                              >
                                {copiedKey === `remind-${t.id}` ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <MessageCircle className="h-3.5 w-3.5" />
                                )}
                                {subEval.isTrial ? "Recordar" : "Cobrar"}
                              </Button>
                            ))}
                        </div>

                        <Button
                          size="sm"
                          disabled={switchingId === t.id}
                          onClick={() => handleEnterSupportMode(t)}
                          className="h-8 text-xs gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
                        >
                          {switchingId === t.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Headphones className="h-3.5 w-3.5" />
                          )}
                          Modo Soporte
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MODAL 1: ALTA RÁPIDA DE NUEVO CLIENTE / NEGOCIO
      ===================================================================== */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">
              Dar de Alta Nuevo Negocio Cliente
            </DialogTitle>
            <DialogDescription>
              Configura identidad, rubro, plan comercial y crea de una vez el usuario Administrador para entregarle su enlace listo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* 1. Identidad y Rubro */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Nombre Comercial del Cliente *</Label>
                <Input
                  value={createForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setCreateForm((prev) => ({
                      ...prev,
                      name,
                      slug: prev.slugEdited ? prev.slug : slugifyName(name),
                    }));
                  }}
                  placeholder="Ej: Divanas Cosméticos"
                />
              </div>
              <div>
                <Label>Identificador URL (Slug) *</Label>
                <Input
                  value={createForm.slug}
                  onChange={(e) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      slug: slugifyName(e.target.value),
                      slugEdited: true,
                    }))
                  }
                  placeholder="divanas"
                  className="font-mono text-xs"
                />
                {createForm.slug && (
                  <p className="text-[11px] text-indigo-600 font-mono mt-0.5">
                    Login: /login/{createForm.slug} · Tienda: /t/{createForm.slug}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Rubro / Modo de Operación *</Label>
                <Select
                  value={createForm.business_type}
                  onValueChange={(v: TenantBusinessType) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      business_type: v,
                      theme_preset: BUSINESS_TYPE_META[v].defaultTheme,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="retail">Retail (Cosméticos / Fiestas / Miscelánea)</SelectItem>
                    <SelectItem value="heladeria">Heladería / Frutería</SelectItem>
                    <SelectItem value="restaurante">Restaurante / Cafetería</SelectItem>
                    <SelectItem value="mixto">Mixto (Todos los módulos)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {BUSINESS_TYPE_META[createForm.business_type].presetHint}
                </p>
              </div>

              <div>
                <Label>Color / Tema Visual de la Tienda</Label>
                <Select
                  value={createForm.theme_preset}
                  onValueChange={(v: TenantThemePreset) =>
                    setCreateForm((prev) => ({ ...prev, theme_preset: v }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(TENANT_THEME_PRESETS).map((th) => (
                      <SelectItem key={th.id} value={th.id}>
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full inline-block"
                            style={{ backgroundColor: th.swatchHex }}
                          />
                          {th.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* 2. Plan Comercial y Vigencia */}
            <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/70 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Plan Comercial y Suscripción
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs">Plan</Label>
                  <Select
                    value={createForm.plan_code}
                    onValueChange={(v: PlanCode) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        plan_code: v,
                        monthly_price: SAAS_PLANS[v].suggestedMonthlyCop,
                      }))
                    }
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.values(SAAS_PLANS).map((p) => (
                        <SelectItem key={p.code} value={p.code}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-xs">Mensualidad (COP)</Label>
                  <Input
                    type="number"
                    value={createForm.monthly_price}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        monthly_price: Number(e.target.value),
                      }))
                    }
                    className="bg-white"
                  />
                </div>

                <div>
                  <Label className="text-xs">Estado Inicial</Label>
                  <Select
                    value={createForm.subscription_status}
                    onValueChange={(v: SubscriptionStatus) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        subscription_status: v,
                        subscription_ends_at:
                          v === "trial" ? addDaysIso(15) : addDaysIso(30),
                      }))
                    }
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Activo (Pagado)</SelectItem>
                      <SelectItem value="trial">Prueba Gratis (15 días)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs">Próximo vencimiento</Label>
                  <Input
                    type="date"
                    value={createForm.subscription_ends_at}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        subscription_ends_at: e.target.value,
                      }))
                    }
                    className="bg-white"
                  />
                </div>
                <div>
                  <Label className="text-xs">Teléfono / WhatsApp Cliente</Label>
                  <Input
                    placeholder="Ej: 573001234567"
                    value={createForm.phone}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    className="bg-white"
                  />
                </div>
                <div>
                  <Label className="text-xs">NIT / Documento</Label>
                  <Input
                    placeholder="Opcional"
                    value={createForm.nit}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, nit: e.target.value }))
                    }
                    className="bg-white"
                  />
                </div>
              </div>
            </div>

            {/* 3. Credenciales del Dueño / Administrador de la Tienda */}
            <div className="rounded-xl border border-indigo-200 p-4 bg-indigo-50/40 space-y-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-950">
                  Credenciales del Dueño / Administrador de la Tienda
                </p>
                <p className="text-[11px] text-slate-600">
                  Con este correo y contraseña el cliente entrará exclusivamente a su negocio (nunca verá tu consola de {BRAND.productName}).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  placeholder="Nombre del dueño"
                  value={createForm.admin_name}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, admin_name: e.target.value }))
                  }
                  className="bg-white"
                />
                <Input
                  type="email"
                  placeholder="admin@cliente.com"
                  value={createForm.admin_email}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, admin_email: e.target.value }))
                  }
                  className="bg-white"
                />
                <Input
                  type="text"
                  placeholder="Clave inicial (mín. 6)"
                  value={createForm.admin_password}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, admin_password: e.target.value }))
                  }
                  className="bg-white font-mono text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCreateTenant}
              disabled={creating}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {creating && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Crear Negocio y Generar Enlaces
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =====================================================================
          MODAL 2: GESTIÓN INTEGRAL DE UN NEGOCIO (PLAN, MÓDULOS, USUARIOS, WHATSAPP)
      ===================================================================== */}
      <Dialog
        open={!!managedTenant}
        onOpenChange={(v) => {
          if (!v) setManagedTenant(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {managedTenant && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between gap-2 pr-6">
                  <div>
                    <DialogTitle className="text-xl font-bold">
                      {managedTenant.name}
                    </DialogTitle>
                    <DialogDescription className="font-mono text-xs">
                      Slug: {managedTenant.slug} · Rubro:{" "}
                      {BUSINESS_TYPE_META[managedTenant.business_type]?.label}
                    </DialogDescription>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      const t = managedTenant;
                      setManagedTenant(null);
                      handleEnterSupportMode(t);
                    }}
                    className="bg-slate-900 hover:bg-slate-800 text-white gap-1.5 text-xs"
                  >
                    <Headphones className="h-3.5 w-3.5" />
                    Entrar a Tienda
                  </Button>
                </div>
              </DialogHeader>

              <Tabs
                value={manageTab}
                onValueChange={(v) => setManageTab(v as any)}
                className="mt-2"
              >
                <TabsList className="grid grid-cols-4 w-full">
                  <TabsTrigger value="billing" className="text-xs">
                    Plan y Cobro
                  </TabsTrigger>
                  <TabsTrigger value="modules" className="text-xs">
                    Módulos y Tema
                  </TabsTrigger>
                  <TabsTrigger value="users" className="text-xs">
                    Usuarios
                  </TabsTrigger>
                  <TabsTrigger value="share" className="text-xs">
                    Enviar Acceso
                  </TabsTrigger>
                </TabsList>

                {/* TAB 1: PLAN Y FACTURACIÓN */}
                <TabsContent value="billing" className="space-y-4 pt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label>Plan Contratado</Label>
                      <Select
                        value={editPlan}
                        onValueChange={(v: PlanCode) => {
                          setEditPlan(v);
                          setEditPrice(SAAS_PLANS[v].suggestedMonthlyCop);
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.values(SAAS_PLANS).map((p) => (
                            <SelectItem key={p.code} value={p.code}>
                              {p.name} (${p.suggestedMonthlyCop.toLocaleString("es-CO")})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          Límite:{" "}
                          <strong>
                            {getPlanMaxUsers(editPlan) !== null
                              ? `${getPlanMaxUsers(editPlan)} usuarios`
                              : "Usuarios ilimitados"}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditModules(
                              getRecommendedModulesForPlan(
                                editPlan,
                                managedTenant.business_type
                              )
                            );
                            toast.info(
                              `Módulos sugeridos del ${SAAS_PLANS[editPlan].name} cargados. Pulsa "Guardar Cambios" para aplicar.`
                            );
                          }}
                          className="text-indigo-600 font-semibold hover:underline"
                        >
                          Aplicar módulos del plan
                        </button>
                      </div>
                    </div>

                    <div>
                      <Label>Tarifa Mensual Acordada (COP)</Label>
                      <Input
                        type="number"
                        value={editPrice}
                        onChange={(e) => setEditPrice(Number(e.target.value))}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label>Estado de Suscripción</Label>
                      <Select
                        value={editSubStatus}
                        onValueChange={(v: SubscriptionStatus) => setEditSubStatus(v)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="active">Activo (3d de gracia al vencer)</SelectItem>
                          <SelectItem value="trial">En Prueba (Bloqueo automático al vencer)</SelectItem>
                          <SelectItem value="past_due">Pago Pendiente (Muestra aviso urgente)</SelectItem>
                          <SelectItem value="suspended">
                            Suspendido (Bloqueo inmediato manual)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="flex items-center justify-between gap-2">
                        <span>Fecha de Vencimiento</span>
                        <span className="space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              const todayIso = getTodayIsoInTimezone();
                              const baseIso =
                                editEndsAt && /^\d{4}-\d{2}-\d{2}$/.test(editEndsAt) && diffCalendarDays(todayIso, editEndsAt) > 0
                                  ? editEndsAt
                                  : todayIso;
                              setEditEndsAt(addDaysToIso(baseIso, 30));
                              setEditSubStatus("active");
                              toast.info(
                                "Estado cambiado a Activo y vencimiento extendido +30 días. Pulsa «Guardar Plan y Estado»."
                              );
                            }}
                            className="text-[11px] text-emerald-700 hover:underline font-semibold"
                          >
                            +30d y Activar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditEndsAt(addDaysIso(30))}
                            className="text-[11px] text-indigo-600 hover:underline font-semibold"
                          >
                            +30d
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditEndsAt(addDaysIso(365))}
                            className="text-[11px] text-indigo-600 hover:underline font-semibold"
                          >
                            +1 año
                          </button>
                        </span>
                      </Label>
                      <div className="relative">
                        <Calendar className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                          type="date"
                          value={editEndsAt}
                          onChange={(e) => setEditEndsAt(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Recordatorio rápido de pago / fin de prueba por WhatsApp */}
                  {(() => {
                    const draftTenant: Tenant = {
                      ...managedTenant,
                      contact_phone: editPhone.trim() || managedTenant.contact_phone,
                      plan_code: editPlan,
                      monthly_price: Number(editPrice) || 0,
                      subscription_status: editSubStatus,
                      subscription_ends_at: editEndsAt || null,
                    };
                    const draftEval = evaluateTenantSubscription(draftTenant);
                    const draftMsg = buildSuperadminPaymentReminderMessage(
                      draftTenant,
                      draftEval
                    );
                    const draftUrl = buildSuperadminPaymentReminderUrl(
                      draftTenant,
                      draftEval
                    );
                    return (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-emerald-950">
                            Recordatorio de pago / fin de prueba (WhatsApp)
                          </p>
                          <p className="text-[11px] text-emerald-800/80">
                            {draftEval.shortBadge
                              ? `Estado actual: ${draftEval.shortBadge}`
                              : "Envía el resumen de plan, valor y fecha de corte al dueño."}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              copyText(
                                "modal-remind",
                                draftMsg,
                                "Recordatorio copiado al portapapeles"
                              )
                            }
                            className="h-8 text-xs gap-1.5 bg-white"
                          >
                            {copiedKey === "modal-remind" ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Copiar
                          </Button>
                          {draftUrl && (
                            <Button
                              type="button"
                              size="sm"
                              asChild
                              className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              <a href={draftUrl} target="_blank" rel="noreferrer">
                                <MessageCircle className="h-3.5 w-3.5" />
                                Abrir WhatsApp
                              </a>
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  <div>
                    <Label>Notas Internas de {BRAND.productName}</Label>
                    <Textarea
                      rows={3}
                      placeholder="Ej: Pagó mes de diciembre por transferencia, incluye 1 impresora térmica..."
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      onClick={handleSaveManagedTenant}
                      disabled={savingManage}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      {savingManage && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                      Guardar Plan y Estado
                    </Button>
                  </div>
                </TabsContent>

                {/* TAB 2: MÓDULOS Y APARIENCIA */}
                <TabsContent value="modules" className="space-y-4 pt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label>Nombre del Negocio</Label>
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>WhatsApp del Dueño (con indicativo, ej. 57300...)</Label>
                      <Input
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="573001234567"
                      />
                    </div>
                  </div>

                  {/* Logo de la Tienda */}
                  <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/70 flex items-center gap-4">
                    <div className="w-14 h-14 rounded-xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                      {editLogoUrl ? (
                        <img
                          src={editLogoUrl}
                          alt={editName}
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <ImageIcon className="h-6 w-6 text-slate-300" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-xs font-bold text-slate-800">Logo del Negocio</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={superLogoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file || !managedTenant) return;
                            if (file.size > 3 * 1024 * 1024) {
                              toast.error("El logo no puede superar los 3 MB.");
                              return;
                            }
                            try {
                              const prevUrl = editLogoUrl;
                              const url = await uploadLogoFile(file, `${managedTenant.id}/brand`);
                              setEditLogoUrl(url);
                              if (prevUrl && prevUrl !== url) {
                                await removeLogoFile(prevUrl).catch(() => {});
                              }
                              toast.success("Logo cargado. Pulsa «Guardar Módulos y Tema» para confirmar.");
                            } catch (err: any) {
                              toast.error(err?.message || "No se pudo subir el logo");
                            } finally {
                              if (superLogoInputRef.current) superLogoInputRef.current.value = "";
                            }
                          }}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={uploadingTenantLogo}
                          onClick={() => superLogoInputRef.current?.click()}
                          className="h-7 text-xs gap-1.5 bg-white"
                        >
                          {uploadingTenantLogo ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {editLogoUrl ? "Cambiar Logo" : "Subir Logo"}
                        </Button>
                        {editLogoUrl && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditLogoUrl(null)}
                            className="h-7 text-xs gap-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Quitar
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <Label className="mb-2 block">Tema Visual de la Tienda</Label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {Object.values(TENANT_THEME_PRESETS).map((th) => {
                        const selected = editTheme === th.id;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() => setEditTheme(th.id)}
                            className={`p-2.5 rounded-xl border text-left transition-all ${
                              selected
                                ? "border-indigo-600 ring-2 ring-indigo-600/20 bg-indigo-50/40"
                                : "border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            <div
                              className="w-6 h-6 rounded-full mb-1.5 shadow-sm"
                              style={{ backgroundColor: th.swatchHex }}
                            />
                            <p className="text-xs font-bold text-slate-900 leading-tight">
                              {th.name}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
                    {MODULE_OPTIONS.map((m) => (
                      <div
                        key={m.key}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-4"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-900">{m.label}</p>
                          <p className="text-[11px] text-slate-500">{m.hint}</p>
                        </div>
                        <Switch
                          checked={Boolean(editModules[m.key])}
                          onCheckedChange={(checked) =>
                            setEditModules((prev) => ({
                              ...prev,
                              [m.key]: checked,
                              ...(m.key === "usa_creditos" && checked
                                ? { usa_clientes: true }
                                : {}),
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>

                  {/* Merchant ID propio de transferYA para este negocio */}
                  <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-3.5 space-y-2">
                    <Label className="text-xs font-bold text-violet-950 block">
                      Merchant ID de transferYA (exclusivo de este negocio)
                    </Label>
                    <Input
                      value={editTransferyaMerchantId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditTransferyaMerchantId(val);
                        if (val.trim() && !editModules.usa_conciliacion_transferencias) {
                          setEditModules((prev) => ({
                            ...prev,
                            usa_conciliacion_transferencias: true,
                          }));
                        }
                      }}
                      placeholder="Ej: 7ba727b7-5f0a-402c-ad47-e020a259e0c3 (opcional)"
                      className="bg-white font-mono text-xs"
                    />
                    <p className="text-[11px] text-slate-600">
                      Cada negocio se conecta únicamente a los dispositivos y notificaciones de su propio Merchant ID en transferYA.
                    </p>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      onClick={handleSaveManagedTenant}
                      disabled={savingManage}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      {savingManage && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                      Guardar Módulos y Tema
                    </Button>
                  </div>
                </TabsContent>

                {/* TAB 3: USUARIOS Y ADMINISTRADORES DE LA TIENDA */}
                <TabsContent value="users" className="space-y-4 pt-4">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-indigo-950 flex items-center gap-1.5">
                      <UserPlus className="h-4 w-4 text-indigo-600" />
                      Crear Administrador o Empleado para {managedTenant.name}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <Input
                        placeholder="Nombre completo"
                        value={newUserForm.full_name}
                        onChange={(e) =>
                          setNewUserForm((f) => ({ ...f, full_name: e.target.value }))
                        }
                        className="bg-white h-9 text-xs"
                      />
                      <Select
                        value={newUserForm.role}
                        onValueChange={(v) => setNewUserForm((f) => ({ ...f, role: v }))}
                      >
                        <SelectTrigger className="bg-white h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Administrador del Negocio</SelectItem>
                          <SelectItem value="subadmin">Sub-Administrador</SelectItem>
                          <SelectItem value="cajero">Cajero</SelectItem>
                          <SelectItem value="mesero">Mesero / Vendedor</SelectItem>
                          <SelectItem value="domiciliario">Domiciliario</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        type="email"
                        placeholder="correo@negocio.com"
                        value={newUserForm.email}
                        onChange={(e) =>
                          setNewUserForm((f) => ({ ...f, email: e.target.value }))
                        }
                        className="bg-white h-9 text-xs"
                      />
                      <Input
                        type="text"
                        placeholder="Contraseña (mín. 6 caracteres)"
                        value={newUserForm.password}
                        onChange={(e) =>
                          setNewUserForm((f) => ({ ...f, password: e.target.value }))
                        }
                        className="bg-white h-9 text-xs font-mono"
                      />
                    </div>
                    <Button
                      size="sm"
                      onClick={handleCreateUserForManagedTenant}
                      disabled={creatingUser}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs"
                    >
                      {creatingUser && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                      Crear Acceso en {managedTenant.name}
                    </Button>
                  </div>

                  {/* Lista de usuarios */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Usuarios asignados a este negocio
                    </p>

                    {loadingTenantUsers ? (
                      <div className="flex justify-center py-6">
                        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                      </div>
                    ) : tenantUsersResult?.rpcMissing ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        Para ver la lista de usuarios aquí, ejecuta el archivo{" "}
                        <strong>03_saas_superadmin_plans_themes.sql</strong> en el SQL Editor de Supabase. (Igualmente ya puedes crear usuarios arriba).
                      </div>
                    ) : (tenantUsersResult?.users.length ?? 0) === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center border border-dashed rounded-xl">
                        Este negocio aún no tiene usuarios propios. Créale su cuenta de Administrador arriba.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                        {tenantUsersResult!.users.map((u) => (
                          <div
                            key={u.id}
                            className="p-3 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate">
                                {u.full_name || u.email}
                              </p>
                              <p className="text-slate-500 truncate">
                                {u.email} ·{" "}
                                <span className="font-semibold text-indigo-600">
                                  {ROLE_LABELS[u.role] || u.role}
                                </span>
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px] gap-1"
                                onClick={() =>
                                  setResetTargetUser({
                                    id: u.id,
                                    email: u.email,
                                    full_name: u.full_name,
                                  })
                                }
                                title="Restablecer contraseña de este usuario"
                              >
                                <KeyRound className="h-3 w-3" />
                                Clave
                              </Button>
                              <Badge variant={u.is_active ? "secondary" : "destructive"}>
                                {u.is_active ? "Activo" : "Bloqueado"}
                              </Badge>
                              <Switch
                                checked={u.is_active}
                                onCheckedChange={() => handleToggleTenantUserActive(u)}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </TabsContent>

                {/* TAB 4: ENLACES DE ACCESO E INVITACIÓN WHATSAPP */}
                <TabsContent value="share" className="space-y-4 pt-4">
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-700">
                        1. Enlace de Ingreso Exclusivo para el Cliente y sus Cajeros (Marca Blanca)
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          readOnly
                          value={`${window.location.origin}/login/${managedTenant.slug}`}
                          className="font-mono text-xs bg-slate-50"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            copyText(
                              "login-url",
                              `${window.location.origin}/login/${managedTenant.slug}`,
                              "Enlace de login copiado"
                            )
                          }
                          className="shrink-0 gap-1.5"
                        >
                          {copiedKey === "login-url" ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                          Copiar
                        </Button>
                        <Button variant="outline" size="icon" asChild>
                          <a
                            href={`/login/${managedTenant.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            title="Previsualizar pantalla de login del cliente"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-700">
                        2. Enlace Público de Catálogo / Pedidos Online (para sus compradores)
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          readOnly
                          value={`${window.location.origin}/t/${managedTenant.slug}`}
                          className="font-mono text-xs bg-slate-50"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            copyText(
                              "store-url",
                              `${window.location.origin}/t/${managedTenant.slug}`,
                              "Enlace de tienda pública copiado"
                            )
                          }
                          className="shrink-0 gap-1.5"
                        >
                          {copiedKey === "store-url" ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                          Copiar
                        </Button>
                        <Button variant="outline" size="icon" asChild>
                          <a
                            href={`/t/${managedTenant.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            title="Abrir catálogo público"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2">
                      <Label className="text-xs font-bold text-slate-700">
                        3. Mensaje de Entrega Listo para WhatsApp
                      </Label>
                      <Textarea
                        readOnly
                        rows={9}
                        value={buildWhatsappMessage(managedTenant)}
                        className="text-xs bg-slate-50 font-sans"
                      />
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          type="button"
                          onClick={() =>
                            copyText(
                              "wa-msg",
                              buildWhatsappMessage(managedTenant),
                              "Mensaje de bienvenida copiado"
                            )
                          }
                          className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2 text-xs"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copiar Mensaje Completo
                        </Button>

                        {managedTenant.contact_phone && (
                          <Button
                            type="button"
                            variant="outline"
                            asChild
                            className="border-emerald-500/40 text-emerald-700 hover:bg-emerald-50 gap-2 text-xs"
                          >
                            <a
                              href={`https://wa.me/${managedTenant.contact_phone.replace(
                                /\D/g,
                                ""
                              )}?text=${encodeURIComponent(
                                buildWhatsappMessage(managedTenant)
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <MessageCircle className="h-4 w-4" />
                              Enviar directo por WhatsApp
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ResetUserPasswordDialog
        open={Boolean(resetTargetUser)}
        onOpenChange={(open) => {
          if (!open) setResetTargetUser(null);
        }}
        targetUser={resetTargetUser}
        tenantSlug={managedTenant?.slug}
      />
    </div>
  );
}
