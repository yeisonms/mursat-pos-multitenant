import { useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Users,
  Plus,
  Search,
  Phone,
  MessageCircle,
  Pencil,
  Trash2,
  ShoppingBag,
  Loader2,
  Calendar,
  StickyNote,
  DollarSign,
} from "lucide-react";
import {
  useCustomers,
  useCustomerOrders,
  useCreateCustomer,
  useUpdateCustomer,
  useDeleteCustomer,
} from "@/hooks/useCustomers";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { Customer } from "@/types/database";

function buildWhatsappUrl(phone: string | null | undefined, businessName?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const full = digits.length === 10 ? `57${digits}` : digits;
  const greeting = encodeURIComponent(
    `Hola! Te escribimos de ${businessName || "nuestra tienda"} 😊`
  );
  return `https://wa.me/${full}?text=${greeting}`;
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((p) => p[0] || "")
    .join("")
    .toUpperCase()
    .slice(0, 2) || "?";
}

export default function CustomersPage() {
  const { tenant } = useAuth();
  const { data: customers = [], isLoading } = useCustomers();
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();
  const deleteCustomer = useDeleteCustomer();

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", notes: "" });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.notes && c.notes.toLowerCase().includes(q))
    );
  }, [customers, search]);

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

  const withPhoneCount = useMemo(
    () => customers.filter((c) => Boolean(c.phone?.trim())).length,
    [customers]
  );

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", phone: "", notes: "" });
    setDialogOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone || "",
      notes: c.notes || "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error("El nombre del cliente es obligatorio.");
      return;
    }
    try {
      if (editing) {
        await updateCustomer.mutateAsync({
          id: editing.id,
          name: form.name,
          phone: form.phone,
          notes: form.notes,
        });
        toast.success("Cliente actualizado");
      } else {
        const created = await createCustomer.mutateAsync({
          name: form.name,
          phone: form.phone || null,
          notes: form.notes || null,
        });
        setSelectedId(created.id);
        toast.success("Cliente registrado");
      }
      setDialogOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "No se pudo guardar el cliente");
    }
  };

  const handleDelete = async (c: Customer) => {
    if (!window.confirm(`¿Eliminar al cliente "${c.name}"? Sus ventas históricas se conservarán.`)) {
      return;
    }
    try {
      await deleteCustomer.mutateAsync(c.id);
      if (selectedId === c.id) setSelectedId(null);
      toast.success("Cliente eliminado");
    } catch (err: any) {
      toast.error(err?.message || "No se pudo eliminar el cliente");
    }
  };

  const selectedWaUrl = buildWhatsappUrl(selectedCustomer?.phone, tenant?.name);

  return (
    <div className="flex flex-col lg:flex-row h-full min-h-[680px] gap-5">
      {/* Left: Directory list */}
      <div className="flex-1 flex flex-col bg-card rounded-2xl border border-border/60 shadow-premium overflow-hidden">
        <div className="p-5 border-b border-border/50 bg-background/40 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <Users className="h-6 w-6 text-primary" />
                Directorio de Clientes
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Base de datos de compradores frecuentes, WhatsApp e historial de compras
              </p>
            </div>
            <Button onClick={openCreate} className="rounded-xl gap-2 h-10 shrink-0">
              <Plus className="h-4 w-4" />
              Nuevo Cliente
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-border/60 bg-background px-3.5 py-2.5">
              <p className="text-[11px] text-muted-foreground uppercase font-semibold">
                Total Clientes
              </p>
              <p className="text-xl font-bold text-foreground">{customers.length}</p>
            </div>
            <div className="rounded-xl border border-border/60 bg-background px-3.5 py-2.5">
              <p className="text-[11px] text-muted-foreground uppercase font-semibold">
                Con WhatsApp / Tel
              </p>
              <p className="text-xl font-bold text-emerald-700">{withPhoneCount}</p>
            </div>
            <div className="hidden sm:block rounded-xl border border-border/60 bg-background px-3.5 py-2.5">
              <p className="text-[11px] text-muted-foreground uppercase font-semibold">
                Resultados Filtro
              </p>
              <p className="text-xl font-bold text-primary">{filtered.length}</p>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, teléfono o notas..."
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
                  : "Sin coincidencias para tu búsqueda"}
              </p>
              <p className="text-xs text-muted-foreground max-w-xs">
                Registra tus clientes frecuentes para consultar su historial de compras y escribirles por WhatsApp en 1 clic.
              </p>
              {customers.length === 0 && (
                <Button onClick={openCreate} size="sm" className="mt-2 gap-1.5 rounded-xl">
                  <Plus className="h-4 w-4" />
                  Registrar primer cliente
                </Button>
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
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{c.name}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {c.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {c.phone}
                            </span>
                          )}
                          {c.notes && (
                            <span className="truncate max-w-[200px]">· {c.notes}</span>
                          )}
                        </div>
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
                        onClick={() => handleDelete(c)}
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

      {/* Right: Customer Purchase History Panel */}
      <div className="w-full lg:w-[400px] shrink-0 bg-card rounded-2xl border border-border/60 shadow-premium flex flex-col overflow-hidden">
        {selectedCustomer ? (
          <>
            <div className="p-5 border-b border-border/50 bg-secondary/20 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-foreground truncate">
                    {selectedCustomer.name}
                  </h2>
                  {selectedCustomer.phone ? (
                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Phone className="h-3.5 w-3.5" />
                      {selectedCustomer.phone}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground mt-0.5">Sin teléfono registrado</p>
                  )}
                </div>

                {selectedWaUrl && (
                  <Button
                    size="sm"
                    asChild
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 rounded-xl shrink-0"
                  >
                    <a href={selectedWaUrl} target="_blank" rel="noreferrer">
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  </Button>
                )}
              </div>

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
              Aquí verás su total acumulado, ticket promedio, botón directo de WhatsApp y su historial de facturas.
            </p>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar Cliente" : "Nuevo Cliente"}</DialogTitle>
            <DialogDescription>
              Guarda los datos de contacto para agilizar futuras ventas y fidelización.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="cust-name">Nombre completo *</Label>
              <Input
                id="cust-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ej: Laura Martínez"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-phone">Teléfono / WhatsApp</Label>
              <Input
                id="cust-phone"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="Ej: 310 555 1234"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-notes">Notas / Preferencias / Dirección</Label>
              <Textarea
                id="cust-notes"
                rows={3}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Ej: Cliente frecuente de cosméticos, dirección de entrega..."
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSave}
              disabled={createCustomer.isPending || updateCustomer.isPending}
            >
              {(createCustomer.isPending || updateCustomer.isPending) && (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              )}
              {editing ? "Guardar Cambios" : "Crear Cliente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
