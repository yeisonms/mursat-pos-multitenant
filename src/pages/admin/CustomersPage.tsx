import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import {
  Users,
  Plus,
  Search,
  Phone,
  MapPin,
  MessageCircle,
  Pencil,
  Trash2,
  ShoppingBag,
  Loader2,
  Calendar,
  StickyNote,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  BookOpenCheck,
} from "lucide-react";
import {
  useCustomers,
  useCustomerOrders,
  useDeleteCustomer,
  formatCustomerDeleteError,
} from "@/hooks/useCustomers";
import { useAuth } from "@/contexts/AuthContext";
import { CustomerFormDialog } from "@/components/admin/CustomerFormDialog";
import { formatWhatsAppPhone } from "@/lib/deliveryUtils";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import type { Customer } from "@/types/database";

type FilterMode = "all" | "missing_phone" | "missing_address" | "complete";

function buildWhatsappUrl(phone: string | null | undefined, businessName?: string): string | null {
  const clean = formatWhatsAppPhone(phone);
  if (!clean) return null;
  const greeting = encodeURIComponent(
    `¡Hola! Te escribimos de ${businessName || "nuestra tienda"} 😊`
  );
  return `https://wa.me/${clean}?text=${greeting}`;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((p) => p[0] || "")
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?"
  );
}

export default function CustomersPage() {
  const navigate = useNavigate();
  const { tenant, hasModule } = useAuth();
  const { data: customers = [], isLoading } = useCustomers();
  const deleteCustomer = useDeleteCustomer();

  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null);

  const stats = useMemo(() => {
    const total = customers.length;
    const withPhone = customers.filter((c) => !!c.phone?.trim()).length;
    const missingPhone = total - withPhone;
    const withAddress = customers.filter((c) => !!c.address?.trim()).length;
    const missingAddress = total - withAddress;
    const complete = customers.filter((c) => !!c.phone?.trim() && !!c.address?.trim()).length;
    return { total, withPhone, missingPhone, withAddress, missingAddress, complete };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const hasPhone = !!c.phone?.trim();
      const hasAddress = !!c.address?.trim();

      if (filterMode === "missing_phone" && hasPhone) return false;
      if (filterMode === "missing_address" && hasAddress) return false;
      if (filterMode === "complete" && (!hasPhone || !hasAddress)) return false;

      if (q) {
        const match =
          c.name.toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q) ||
          (c.address || "").toLowerCase().includes(q) ||
          (c.notes || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [customers, filterMode, search]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedId) ?? null,
    [customers, selectedId]
  );

  const { data: customerOrders = [], isLoading: loadingOrders } =
    useCustomerOrders(selectedCustomer);

  const customerStats = useMemo(() => {
    const closed = customerOrders.filter((o) =>
      ["cerrado", "entregado"].includes(o.status)
    );
    const totalSpent = closed.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const avgTicket = closed.length > 0 ? Math.round(totalSpent / closed.length) : 0;
    const lastOrder = closed[0]?.closed_at || closed[0]?.created_at || null;
    return {
      totalOrders: closed.length,
      totalSpent,
      avgTicket,
      lastOrder,
    };
  }, [customerOrders]);

  const openCreate = () => {
    setEditingCustomer(null);
    setFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    setFormOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingCustomer) return;
    const targetName = deletingCustomer.name;
    try {
      await deleteCustomer.mutateAsync(deletingCustomer.id);
      if (selectedId === deletingCustomer.id) setSelectedId(null);
      toast.success(`Cliente "${targetName}" eliminado`);
      setDeletingCustomer(null);
    } catch (err: any) {
      setDeletingCustomer(null);
      const formatted = formatCustomerDeleteError(err);
      const isCreditBlock = Boolean(err?.isCreditConstraint || formatted.isCreditConstraint);
      toast.error(err?.title || formatted.title, {
        description: err?.message || formatted.description,
        duration: 7000,
        ...(isCreditBlock && hasModule("usa_creditos")
          ? {
              action: {
                label: "Ir a Créditos",
                onClick: () => navigate("/admin/credits"),
              },
            }
          : {}),
      });
    }
  };

  const selectedWaUrl = buildWhatsappUrl(selectedCustomer?.phone, tenant?.name);

  return (
    <div className="flex flex-col lg:flex-row h-full min-h-[680px] gap-5">
      {/* Left: Directory list + Data quality filters */}
      <div className="flex-1 flex flex-col bg-card rounded-2xl border border-border/60 shadow-premium overflow-hidden">
        <div className="p-5 border-b border-border/50 bg-background/40 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <Users className="h-6 w-6 text-primary" />
                Gestión de Clientes
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Directorio con teléfono WhatsApp, dirección habitual, filtros de calidad e historial de compras
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasModule("usa_creditos") && (
                <Button
                  variant="outline"
                  onClick={() => navigate("/admin/credits")}
                  className="rounded-xl gap-1.5 h-10"
                >
                  <BookOpenCheck className="h-4 w-4 text-amber-600" />
                  Ver Créditos
                </Button>
              )}
              <Button onClick={openCreate} className="rounded-xl gap-2 h-10">
                <Plus className="h-4 w-4" />
                Nuevo Cliente
              </Button>
            </div>
          </div>

          {/* Clickable KPI Filters (Sinver + Mursat) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={cn(
                "text-left rounded-xl border px-3.5 py-2.5 bg-background transition-all",
                filterMode === "all"
                  ? "ring-2 ring-primary border-primary"
                  : "border-border/60 hover:border-primary/40"
              )}
            >
              <p className="text-[11px] text-muted-foreground uppercase font-semibold">
                Total Clientes
              </p>
              <p className="text-xl font-bold text-foreground">{stats.total}</p>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilterMode((prev) => (prev === "missing_phone" ? "all" : "missing_phone"))
              }
              className={cn(
                "text-left rounded-xl border px-3.5 py-2.5 bg-amber-50/70 border-amber-200 transition-all",
                filterMode === "missing_phone" && "ring-2 ring-amber-500"
              )}
            >
              <p className="text-[11px] text-amber-800 uppercase font-bold flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" />
                Sin Teléfono
              </p>
              <p className="text-xl font-bold text-amber-900">{stats.missingPhone}</p>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilterMode((prev) => (prev === "missing_address" ? "all" : "missing_address"))
              }
              className={cn(
                "text-left rounded-xl border px-3.5 py-2.5 bg-background transition-all",
                filterMode === "missing_address"
                  ? "ring-2 ring-primary border-primary"
                  : "border-border/60 hover:border-primary/40"
              )}
            >
              <p className="text-[11px] text-muted-foreground uppercase font-semibold">
                Sin Dirección
              </p>
              <p className="text-xl font-bold text-foreground">{stats.missingAddress}</p>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilterMode((prev) => (prev === "complete" ? "all" : "complete"))
              }
              className={cn(
                "text-left rounded-xl border px-3.5 py-2.5 bg-emerald-50/60 border-emerald-200 transition-all",
                filterMode === "complete" && "ring-2 ring-emerald-500"
              )}
            >
              <p className="text-[11px] text-emerald-800 uppercase font-bold flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                Completos
              </p>
              <p className="text-xl font-bold text-emerald-800">{stats.complete}</p>
            </button>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, teléfono, dirección o notas..."
              className="pl-9 h-10 rounded-xl bg-background"
            />
          </div>
        </div>

        <ScrollArea className="flex-1">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-primary/40" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center space-y-2">
              <Users className="h-10 w-10 text-muted-foreground/30" />
              <p className="text-sm font-semibold text-foreground">
                {customers.length === 0
                  ? "Aún no tienes clientes registrados"
                  : "Sin coincidencias para este filtro"}
              </p>
              <p className="text-xs text-muted-foreground max-w-xs">
                Registra tus clientes frecuentes para reutilizarlos en ventas, domicilios, créditos y WhatsApp.
              </p>
              {customers.length === 0 ? (
                <Button onClick={openCreate} size="sm" className="mt-2 gap-1.5 rounded-xl">
                  <Plus className="h-4 w-4" />
                  Registrar primer cliente
                </Button>
              ) : (
                filterMode !== "all" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setFilterMode("all")}
                    className="mt-2 rounded-xl"
                  >
                    Ver todos los clientes
                  </Button>
                )
              )}
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {filtered.map((c) => {
                const isSelected = c.id === selectedId;
                const waUrl = buildWhatsappUrl(c.phone, tenant?.name);
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className={`px-5 py-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      isSelected ? "bg-primary/5" : "hover:bg-secondary/30"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          isSelected
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-foreground"
                        }`}
                      >
                        {getInitials(c.name)}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-foreground truncate">{c.name}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {c.phone ? (
                            <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                              <Phone className="h-3 w-3" />
                              {c.phone}
                            </span>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-[10px] py-0 px-1.5 bg-amber-50 text-amber-800 border-amber-200"
                            >
                              Falta teléfono
                            </Badge>
                          )}
                          {c.address && (
                            <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">{c.address}</span>
                            </span>
                          )}
                        </div>
                        {c.notes && (
                          <p className="text-[11px] text-muted-foreground truncate max-w-[300px]">
                            📝 {c.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {waUrl && (
                        <Button
                          variant="ghost"
                          size="icon"
                          asChild
                          className="h-8 w-8 rounded-lg text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                          title="Escribir por WhatsApp"
                        >
                          <a href={waUrl} target="_blank" rel="noreferrer">
                            <MessageCircle className="h-4 w-4" />
                          </a>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-lg text-muted-foreground hover:text-primary"
                        onClick={() => openEdit(c)}
                        title="Editar cliente"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                        onClick={() => setDeletingCustomer(c)}
                        title="Eliminar cliente"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </div>

      {/* Right: Customer Detail & Purchase History Panel */}
      <div className="w-full lg:w-[400px] shrink-0 bg-card rounded-2xl border border-border/60 shadow-premium flex flex-col overflow-hidden">
        {selectedCustomer ? (
          <>
            <div className="p-5 border-b border-border/50 bg-secondary/20 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-lg font-bold text-foreground truncate">
                    {selectedCustomer.name}
                  </h2>
                  {selectedCustomer.phone ? (
                    <a
                      href={`tel:${selectedCustomer.phone.replace(/\s+/g, "")}`}
                      className="text-xs text-primary font-medium flex items-center gap-1 hover:underline"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {selectedCustomer.phone}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEdit(selectedCustomer)}
                      className="text-xs text-amber-700 font-medium hover:underline"
                    >
                      + Agregar teléfono / WhatsApp
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEdit(selectedCustomer)}
                    className="rounded-xl h-8 px-2.5"
                    title="Editar datos"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {selectedWaUrl && (
                    <Button
                      size="sm"
                      asChild
                      className="bg-[#25D366] hover:bg-[#1da851] text-white gap-1.5 rounded-xl h-8 shrink-0"
                    >
                      <a href={selectedWaUrl} target="_blank" rel="noreferrer">
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    </Button>
                  )}
                </div>
              </div>

              {selectedCustomer.address && (
                <div className="rounded-xl bg-background/80 border border-border/50 px-3 py-2 text-xs text-foreground/85 flex items-start gap-2">
                  <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                  <span>{selectedCustomer.address}</span>
                </div>
              )}

              {selectedCustomer.notes && (
                <div className="rounded-xl bg-background/80 border border-border/50 px-3 py-2 text-xs text-muted-foreground flex items-start gap-2">
                  <StickyNote className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                  <span>{selectedCustomer.notes}</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="rounded-xl bg-background border border-border/60 p-2.5 text-center">
                  <p className="text-[10px] uppercase text-muted-foreground font-semibold">Compras</p>
                  <p className="text-base font-bold text-foreground">{customerStats.totalOrders}</p>
                </div>
                <div className="rounded-xl bg-background border border-border/60 p-2.5 text-center">
                  <p className="text-[10px] uppercase text-muted-foreground font-semibold">Total</p>
                  <p className="text-sm font-bold text-emerald-700">
                    ${customerStats.totalSpent.toLocaleString("es-CO")}
                  </p>
                </div>
                <div className="rounded-xl bg-background border border-border/60 p-2.5 text-center">
                  <p className="text-[10px] uppercase text-muted-foreground font-semibold">Promedio</p>
                  <p className="text-sm font-bold text-primary">
                    ${customerStats.avgTicket.toLocaleString("es-CO")}
                  </p>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-b border-border/40 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <ShoppingBag className="h-3.5 w-3.5" />
                Historial de Compras
              </span>
              {customerStats.lastOrder && (
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  Última: {format(new Date(customerStats.lastOrder), "dd/MM/yy")}
                </span>
              )}
            </div>

            <ScrollArea className="flex-1 p-4">
              {loadingOrders ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : customerOrders.length === 0 ? (
                <div className="text-center py-10 space-y-1.5">
                  <DollarSign className="h-8 w-8 text-muted-foreground/30 mx-auto" />
                  <p className="text-xs font-semibold text-foreground">Sin compras registradas aún</p>
                  <p className="text-[11px] text-muted-foreground">
                    Cuando cobres a nombre de este cliente, sus compras aparecerán aquí automáticamente.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-xl border border-border/60 bg-background/60 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-foreground">
                            Venta #{ord.order_number}
                          </span>
                          <Badge
                            variant={ord.status === "cancelado" ? "destructive" : "secondary"}
                            className="text-[10px] capitalize"
                          >
                            {ord.status}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {format(new Date(ord.closed_at || ord.created_at), "dd/MM/yyyy HH:mm")} ·{" "}
                          {ord.payment_method || "Sin medio"}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-foreground shrink-0">
                        ${Number(ord.total_amount || 0).toLocaleString("es-CO")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            <Users className="h-12 w-12 text-muted-foreground/25" />
            <p className="text-sm font-semibold text-foreground">Selecciona un cliente</p>
            <p className="text-xs text-muted-foreground max-w-xs">
              Aquí verás su dirección, teléfono, total acumulado, ticket promedio, WhatsApp y su historial de compras.
            </p>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <CustomerFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        customer={editingCustomer}
        onSuccess={(saved) => {
          setSelectedId(saved.id);
        }}
      />

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deletingCustomer}
        onOpenChange={(open) => !open && setDeletingCustomer(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              Vas a eliminar a <strong>{deletingCustomer?.name}</strong>. Sus pedidos históricos se conservarán sin romper los reportes de ventas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
