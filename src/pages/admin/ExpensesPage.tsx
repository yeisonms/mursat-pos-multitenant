import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { ROUTE_ROLE_GROUPS, hasAllowedRole } from "@/lib/roleAccess";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Receipt,
  Search,
  CalendarCheck,
  TrendingUp,
  Pencil,
  Trash2,
  Wallet,
  Building2,
  Loader2,
  Tags,
} from "lucide-react";
import { format } from "date-fns";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ExpenseFormDialog } from "@/components/admin/ExpenseFormDialog";
import {
  FixedExpenseTemplatesDialog,
  loadFixedExpenseTemplates,
  countPendingConfiguredTemplates,
} from "@/components/admin/FixedExpenseTemplatesDialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import type { Expense, ExpenseCategory } from "@/types/database";

function formatMoney(value: number): string {
  return `$${Math.round(Number(value || 0)).toLocaleString("es-CO")}`;
}

function formatExpenseDate(rawDate: string): string {
  if (!rawDate) return "—";
  const d = rawDate.includes("T") ? new Date(rawDate) : new Date(`${rawDate}T12:00:00`);
  return format(d, "dd/MM/yyyy");
}

export default function ExpensesPage() {
  const navigate = useNavigate();
  const { role, tenantId } = useAuth();
  const canManageFinance = hasAllowedRole(role, ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState("gastos");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<ExpenseCategory | null>(null);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [templatesTick, setTemplatesTick] = useState(0);
  const [newCatName, setNewCatName] = useState("");

  // Filters state
  const [dateFilter, setDateFilter] = useState(format(new Date(), "yyyy-MM"));
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const { data: expenses = [], isLoading: loadingExpenses } = useQuery<Expense[]>({
    queryKey: ["expenses", tenantId ?? "default", dateFilter, categoryFilter],
    queryFn: async () => {
      let q = supabase
        .from("expenses")
        .select(`
          *,
          expense_categories(id, name),
          cash_registers(id, opened_at)
        `)
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false });

      if (tenantId) {
        q = q.eq("tenant_id", tenantId);
      }

      if (categoryFilter !== "all") {
        q = q.eq("category_id", categoryFilter);
      }

      const { data, error } = await q;
      if (error) throw error;

      const filtered = (data ?? []).filter((e: any) =>
        String(e.expense_date || "").startsWith(dateFilter)
      );
      return filtered as Expense[];
    },
  });

  const { data: categories = [], isLoading: loadingCategories } = useQuery<ExpenseCategory[]>({
    queryKey: ["expense-categories", tenantId ?? "default"],
    queryFn: async () => {
      let q = supabase
        .from("expense_categories")
        .select("*")
        .order("name");
      if (tenantId) {
        q = q.eq("tenant_id", tenantId);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as ExpenseCategory[];
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase.from("expense_categories").insert({ name });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expense-categories"] });
      toast.success("Categoría creada");
      setNewCatName("");
    },
    onError: (err: any) => {
      if (err?.code === "23505") {
        toast.error("Ya existe una categoría con ese nombre");
      } else {
        toast.error(err?.message || "Error al crear categoría");
      }
    },
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: async (expense: Expense) => {
      const { error } = await supabase.from("expenses").delete().eq("id", expense.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["profitability-expenses"] });
      queryClient.invalidateQueries({ queryKey: ["cash-registers"] });
      queryClient.invalidateQueries({ queryKey: ["cash-register-expenses"] });
      toast.success("Gasto eliminado correctamente");
      setDeletingExpense(null);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Error al eliminar el gasto");
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: async (cat: ExpenseCategory) => {
      const { error } = await supabase
        .from("expense_categories")
        .delete()
        .eq("id", cat.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expense-categories"] });
      toast.success("Categoría eliminada");
      setDeletingCategory(null);
    },
    onError: (err: any) => {
      if (err?.code === "23503") {
        toast.error(
          "No se puede eliminar esta categoría porque ya tiene gastos registrados."
        );
      } else {
        toast.error(err?.message || "Error al eliminar la categoría");
      }
      setDeletingCategory(null);
    },
  });

  const visibleExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return expenses;
    return expenses.filter((e) => {
      const cat = e.expense_categories?.name || "";
      const prov = e.provider || "";
      const notes = e.notes || "";
      const method = e.payment_method || "";
      return (
        cat.toLowerCase().includes(q) ||
        prov.toLowerCase().includes(q) ||
        notes.toLowerCase().includes(q) ||
        method.toLowerCase().includes(q)
      );
    });
  }, [expenses, searchTerm]);

  const stats = useMemo(() => {
    const totalAmount = visibleExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const cashRegisterTotal = visibleExpenses
      .filter((e) => Boolean(e.cash_register_id))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const standaloneTotal = totalAmount - cashRegisterTotal;
    return { totalAmount, cashRegisterTotal, standaloneTotal };
  }, [visibleExpenses]);

  const pendingTemplatesCount = useMemo(() => {
    const templates = loadFixedExpenseTemplates(tenantId);
    return countPendingConfiguredTemplates(templates, expenses as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenses, dateFilter, templatesTick, tenantId]);

  const openCreateExpense = () => {
    setEditingExpense(null);
    setIsFormOpen(true);
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setIsFormOpen(true);
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header & Tabs */}
      <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Control de Gastos y Egresos
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Registra egresos diarios de caja y costos fijos mensuales como arriendo, nómina y servicios
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="bg-secondary/50 border border-border/60 rounded-xl p-1 h-auto">
            <TabsTrigger
              value="gastos"
              className="rounded-lg px-4 py-2 text-xs sm:text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-1.5"
            >
              <Receipt className="h-4 w-4" />
              Gastos ({expenses.length})
            </TabsTrigger>
            <TabsTrigger
              value="categorias"
              className="rounded-lg px-4 py-2 text-xs sm:text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-1.5"
            >
              <Tags className="h-4 w-4" />
              Cat. de Gastos ({categories.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {activeTab === "gastos" && (
        <div className="space-y-5">
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Registros del Mes
                </p>
                <p className="text-2xl font-bold text-foreground mt-1">
                  {visibleExpenses.length}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Período {dateFilter}
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-pastel-pink/80 text-primary flex items-center justify-center shrink-0">
                <Receipt className="h-5 w-5" />
              </div>
            </div>

            <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Total Gastos del Mes
                </p>
                <p className="text-2xl font-bold text-foreground mt-1 tabular-nums">
                  {formatMoney(stats.totalAmount)}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Suma de egresos filtrados
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-pastel-blush text-primary flex items-center justify-center shrink-0">
                <Wallet className="h-5 w-5" />
              </div>
            </div>

            <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Origen del Pago
                </p>
                <p className="text-sm font-bold text-foreground mt-1.5 tabular-nums">
                  De caja: {formatMoney(stats.cashRegisterTotal)}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                  Banco / Fijos: {formatMoney(stats.standaloneTotal)}
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-pastel-mint text-pastel-mint-foreground flex items-center justify-center shrink-0">
                <Building2 className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* Main Card */}
          <div className="bg-card rounded-2xl border border-border/60 shadow-premium overflow-hidden">
            {/* Toolbar & Filters */}
            <div className="p-5 border-b border-border/50 bg-background/40 space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button className="rounded-xl h-10 gap-2" onClick={openCreateExpense}>
                    <Plus className="h-4 w-4" />
                    Nuevo gasto
                  </Button>
                  {canManageFinance && (
                    <Button
                      variant="outline"
                      className="rounded-xl h-10 gap-2 border-primary/40 text-primary hover:bg-primary/5"
                      onClick={() => setIsTemplatesOpen(true)}
                    >
                      <CalendarCheck className="h-4 w-4" />
                      Plantilla Gastos Fijos
                      {pendingTemplatesCount > 0 && (
                        <Badge className="bg-primary text-primary-foreground rounded-full px-1.5 py-0 text-[10px] h-5">
                          {pendingTemplatesCount}
                        </Badge>
                      )}
                    </Button>
                  )}
                </div>
                {canManageFinance && (
                  <Button
                    variant="outline"
                    className="rounded-xl h-10 gap-2 border-emerald-600/40 text-emerald-700 hover:bg-emerald-50"
                    onClick={() =>
                      navigate(`/admin/sales?tab=rentabilidad&month=${dateFilter}`)
                    }
                  >
                    <TrendingUp className="h-4 w-4" />
                    Ver Rentabilidad (P&amp;G)
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground font-medium">
                    Mes *
                  </label>
                  <Input
                    type="month"
                    value={dateFilter}
                    onChange={(e) => {
                      if (e.target.value) setDateFilter(e.target.value);
                    }}
                    className="h-9 rounded-xl bg-background border-border/60 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground font-medium">
                    Categoría
                  </label>
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="h-9 rounded-xl bg-background border-border/60 text-sm">
                      <SelectValue placeholder="Todas las categorías" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas las categorías</SelectItem>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground font-medium">
                    Buscar
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Proveedor, nota o categoría..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-9 pl-9 rounded-xl bg-background border-border/60 text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-secondary/25">
                  <TableRow className="text-[11px] uppercase tracking-wider">
                    <TableHead className="pl-5">Fecha del gasto</TableHead>
                    <TableHead>Categoría</TableHead>
                    <TableHead>Proveedor</TableHead>
                    <TableHead>Origen / Medio</TableHead>
                    <TableHead>Comentario</TableHead>
                    <TableHead className="text-right">Importe</TableHead>
                    <TableHead className="text-right pr-5 w-[110px]">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingExpenses ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <TableRow key={i}>
                        <TableCell colSpan={7}>
                          <Skeleton className="h-10 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : visibleExpenses.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-44 text-center text-muted-foreground"
                      >
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Search className="h-8 w-8 text-muted-foreground/35" />
                          <p className="text-foreground font-semibold text-sm">
                            No hay gastos registrados para este filtro
                          </p>
                          <p className="text-xs">
                            Usa “Nuevo gasto” o “Plantilla Gastos Fijos” para comenzar.
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    visibleExpenses.map((expense) => (
                      <TableRow
                        key={expense.id}
                        className="hover:bg-secondary/20 transition-colors"
                      >
                        <TableCell className="pl-5 text-xs text-nowrap">
                          <div className="font-semibold text-foreground">
                            {formatExpenseDate(expense.expense_date)}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            Reg. {format(new Date(expense.created_at), "dd/MM HH:mm")}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge
                            variant="secondary"
                            className="rounded-full bg-pastel-pink/65 text-primary border-0 font-medium text-[11px]"
                          >
                            {expense.expense_categories?.name || "Genérica"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-foreground">
                          {expense.provider || "—"}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-foreground font-medium">
                              {expense.payment_method || "Efectivo"}
                            </span>
                            {expense.cash_register_id ? (
                              <Badge
                                variant="outline"
                                className="text-[10px] py-0 px-1.5 rounded-full border-amber-300 bg-amber-50 text-amber-800"
                              >
                                De caja
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[10px] py-0 px-1.5 rounded-full border-border text-muted-foreground"
                              >
                                Independiente
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[220px] truncate">
                          {expense.notes || "—"}
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums text-foreground">
                          {formatMoney(expense.amount)}
                        </TableCell>
                        <TableCell className="text-right pr-5">
                          {canManageFinance || Boolean(expense.cash_register_id) ? (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditExpense(expense)}
                                title="Editar gasto"
                                className="h-8 w-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setDeletingExpense(expense)}
                                title="Eliminar gasto"
                                className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">Solo admin</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "categorias" && (
        <div className="bg-card p-6 rounded-2xl border border-border/60 shadow-premium max-w-2xl space-y-6">
          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 space-y-1.5 w-full">
              <label className="text-sm font-medium text-foreground">
                Nueva Categoría de Gasto
              </label>
              <Input
                placeholder="Ej: Arriendo, Servicios Públicos, Publicidad..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newCatName.trim()) {
                    e.preventDefault();
                    createCategoryMutation.mutate(newCatName.trim());
                  }
                }}
                className="rounded-xl"
              />
            </div>
            <Button
              onClick={() => {
                if (newCatName.trim()) createCategoryMutation.mutate(newCatName.trim());
              }}
              disabled={createCategoryMutation.isPending || !newCatName.trim()}
              className="rounded-xl w-full sm:w-auto gap-2"
            >
              {createCategoryMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Agregar
            </Button>
          </div>

          <div className="rounded-xl border border-border/60 overflow-hidden">
            <Table>
              <TableHeader className="bg-secondary/25">
                <TableRow>
                  <TableHead className="pl-4">Nombre de la Categoría</TableHead>
                  <TableHead className="w-[120px] text-right pr-4">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingCategories ? (
                  <TableRow>
                    <TableCell colSpan={2}>
                      <Skeleton className="h-10 w-full" />
                    </TableCell>
                  </TableRow>
                ) : categories.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={2}
                      className="text-center py-8 text-muted-foreground"
                    >
                      Sin categorías registradas
                    </TableCell>
                  </TableRow>
                ) : (
                  categories.map((c) => (
                    <TableRow key={c.id} className="hover:bg-secondary/15">
                      <TableCell className="pl-4 font-medium text-foreground">
                        {c.name}
                      </TableCell>
                      <TableCell className="text-right pr-4">
                        {canManageFinance ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeletingCategory(c)}
                            className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg gap-1.5 text-xs"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Eliminar
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Solo admin</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground">
            Por integridad contable, solo se pueden eliminar categorías que no tengan gastos asociados.
          </p>
        </div>
      )}

      {/* Create / Edit Expense Dialog */}
      <ExpenseFormDialog
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) setEditingExpense(null);
        }}
        editingExpense={editingExpense}
        onSuccess={() => setActiveTab("gastos")}
      />

      {/* Fixed Expense Templates Dialog */}
      <FixedExpenseTemplatesDialog
        open={isTemplatesOpen}
        onOpenChange={(v) => {
          setIsTemplatesOpen(v);
          if (!v) setTemplatesTick((t) => t + 1);
        }}
        monthStr={dateFilter}
        monthExpenses={expenses as any}
        existingCategoryNames={categories.map((c) => c.name)}
        onLoaded={() => setTemplatesTick((t) => t + 1)}
      />

      {/* Confirm Delete Expense */}
      <AlertDialog
        open={Boolean(deletingExpense)}
        onOpenChange={(open) => {
          if (!open) setDeletingExpense(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este gasto?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-1.5">
              <span className="block">
                Se eliminará{" "}
                <strong className="text-foreground">
                  {deletingExpense?.expense_categories?.name || "Gasto"}
                </strong>{" "}
                por{" "}
                <strong className="text-foreground">
                  {formatMoney(deletingExpense?.amount ?? 0)}
                </strong>{" "}
                ({formatExpenseDate(deletingExpense?.expense_date || "")}).
              </span>
              {deletingExpense?.cash_register_id && (
                <span className="block text-amber-700">
                  Este gasto estaba vinculado a un arqueo de caja: su monto se devolverá
                  automáticamente al efectivo esperado de esa caja.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingExpense && deleteExpenseMutation.mutate(deletingExpense)}
              disabled={deleteExpenseMutation.isPending}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteExpenseMutation.isPending ? "Eliminando..." : "Sí, eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Delete Category */}
      <AlertDialog
        open={Boolean(deletingCategory)}
        onOpenChange={(open) => {
          if (!open) setDeletingCategory(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar categoría “{deletingCategory?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Solo podrá eliminarse si no tiene gastos históricos vinculados. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingCategory && deleteCategoryMutation.mutate(deletingCategory)}
              disabled={deleteCategoryMutation.isPending}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteCategoryMutation.isPending ? "Eliminando..." : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
