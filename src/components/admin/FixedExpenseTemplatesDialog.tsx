import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarCheck,
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { format, subMonths } from "date-fns";
import { es } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { generateUUID } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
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
import type { ProfitabilityExpenseInput } from "@/lib/profitability";

export interface FixedExpenseTemplate {
  id: string;
  name: string;
  categoryName: string;
  provider: string;
  paymentMethod: string;
  amount: number;
}

const STORAGE_KEY = "mursat_fixed_expense_templates_v1";

export function getFixedExpenseStorageKey(tenantId?: string | null): string {
  const cleanId = tenantId?.trim();
  return cleanId ? `${STORAGE_KEY}_${cleanId}` : STORAGE_KEY;
}

const DEFAULT_TEMPLATES: FixedExpenseTemplate[] = [
  {
    id: "tpl-arriendo",
    name: "Arriendo del local",
    categoryName: "Arriendo",
    provider: "Arrendador",
    paymentMethod: "Transferencia",
    amount: 0,
  },
  {
    id: "tpl-nomina",
    name: "Nómina mensual",
    categoryName: "Nómina",
    provider: "Equipo de trabajo",
    paymentMethod: "Transferencia",
    amount: 0,
  },
  {
    id: "tpl-servicios",
    name: "Servicios públicos (Energía, Agua, Gas)",
    categoryName: "Servicios",
    provider: "Empresas públicas",
    paymentMethod: "Transferencia",
    amount: 0,
  },
  {
    id: "tpl-internet",
    name: "Internet y telefonía",
    categoryName: "Servicios",
    provider: "Operador telecom",
    paymentMethod: "Transferencia",
    amount: 0,
  },
];

const SUGGESTED_CATEGORIES = [
  "Arriendo",
  "Nómina",
  "Servicios",
  "Mantenimiento",
  "Publicidad",
  "Contador / Legal",
  "Otros",
];

function norm(str: string): string {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function loadFixedExpenseTemplates(tenantId?: string | null): FixedExpenseTemplate[] {
  try {
    const raw = localStorage.getItem(getFixedExpenseStorageKey(tenantId));
    if (!raw) return DEFAULT_TEMPLATES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_TEMPLATES;
    return parsed.map((item: any) => ({
      id: String(item.id || generateUUID()),
      name: String(item.name || "Gasto fijo"),
      categoryName: String(item.categoryName || "Otros"),
      provider: String(item.provider || ""),
      paymentMethod: String(item.paymentMethod || "Transferencia"),
      amount: Math.max(0, Number(item.amount || 0)),
    }));
  } catch {
    return DEFAULT_TEMPLATES;
  }
}

export function saveFixedExpenseTemplates(
  templates: FixedExpenseTemplate[],
  tenantId?: string | null
): void {
  try {
    localStorage.setItem(getFixedExpenseStorageKey(tenantId), JSON.stringify(templates));
  } catch {
    // ignore storage quota errors
  }
}

export function isTemplateAlreadyLoadedInMonth(
  tpl: FixedExpenseTemplate,
  monthExpenses: ProfitabilityExpenseInput[]
): boolean {
  const targetMarker = norm(`[fijo mensual] ${tpl.name}`);
  const targetName = norm(tpl.name);
  const targetCat = norm(tpl.categoryName);

  return monthExpenses.some((exp) => {
    const expNotes = norm(exp.notes || "");
    const expCat = norm(exp.expense_categories?.name || "");
    if (expNotes.includes(targetMarker)) return true;
    if (expNotes.includes("[fijo mensual]") && targetName && expNotes.includes(targetName)) {
      return true;
    }
    // También detectar si cargaron manualmente esa categoría con el mismo monto exacto (> 0)
    if (
      tpl.amount > 0 &&
      expCat === targetCat &&
      Math.round(Number(exp.amount || 0)) === Math.round(tpl.amount) &&
      (targetCat === "arriendo" || targetCat === "nomina")
    ) {
      return true;
    }
    return false;
  });
}

export function countPendingConfiguredTemplates(
  templates: FixedExpenseTemplate[],
  monthExpenses: ProfitabilityExpenseInput[]
): number {
  return templates.filter(
    (t) => t.amount > 0 && !isTemplateAlreadyLoadedInMonth(t, monthExpenses)
  ).length;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Formato "yyyy-MM", ej. "2026-12" */
  monthStr: string;
  monthExpenses: ProfitabilityExpenseInput[];
  existingCategoryNames: string[];
  onLoaded?: () => void;
}

export function FixedExpenseTemplatesDialog({
  open,
  onOpenChange,
  monthStr,
  monthExpenses,
  existingCategoryNames,
  onLoaded,
}: Props) {
  const qc = useQueryClient();
  const { tenantId } = useAuth();
  const [templates, setTemplates] = useState<FixedExpenseTemplate[]>(() =>
    loadFixedExpenseTemplates(tenantId)
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [copyingPrev, setCopyingPrev] = useState(false);

  const monthDate = useMemo(() => {
    const [y, m] = monthStr.split("-").map(Number);
    return new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
  }, [monthStr]);

  const monthLabel = useMemo(
    () => format(monthDate, "MMMM yyyy", { locale: es }),
    [monthDate]
  );

  const allCategoryChoices = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of [...SUGGESTED_CATEGORIES, ...existingCategoryNames]) {
      const clean = c.trim();
      if (clean && !map.has(norm(clean))) {
        map.set(norm(clean), clean);
      }
    }
    return Array.from(map.values());
  }, [existingCategoryNames]);

  const loadedMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const tpl of templates) {
      map.set(tpl.id, isTemplateAlreadyLoadedInMonth(tpl, monthExpenses));
    }
    return map;
  }, [templates, monthExpenses]);

  // Al abrir el modal, refrescar selección por defecto (pendientes con monto > 0)
  useEffect(() => {
    if (!open) return;
    const loaded = loadFixedExpenseTemplates(tenantId);
    setTemplates(loaded);
    const defaultSelected = loaded
      .filter((t) => t.amount > 0 && !isTemplateAlreadyLoadedInMonth(t, monthExpenses))
      .map((t) => t.id);
    setSelectedIds(defaultSelected);
  }, [open, monthStr, monthExpenses, tenantId]);

  const updateTemplates = (next: FixedExpenseTemplate[]) => {
    setTemplates(next);
    saveFixedExpenseTemplates(next, tenantId);
  };

  const handleFieldChange = (
    id: string,
    patch: Partial<FixedExpenseTemplate>
  ) => {
    const next = templates.map((t) => (t.id === id ? { ...t, ...patch } : t));
    updateTemplates(next);
    // Si el usuario escribe un monto > 0 en una fila pendiente, seleccionarla automáticamente
    if (
      patch.amount !== undefined &&
      Number(patch.amount) > 0 &&
      !loadedMap.get(id) &&
      !selectedIds.includes(id)
    ) {
      setSelectedIds((prev) => [...prev, id]);
    }
  };

  const handleAddTemplate = () => {
    const newTpl: FixedExpenseTemplate = {
      id: generateUUID(),
      name: "",
      categoryName: "Arriendo",
      provider: "",
      paymentMethod: "Transferencia",
      amount: 0,
    };
    updateTemplates([...templates, newTpl]);
  };

  const handleRemoveTemplate = (id: string) => {
    updateTemplates(templates.filter((t) => t.id !== id));
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  };

  const toggleSelection = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id)
    );
  };

  const handleCopyPreviousMonth = async () => {
    setCopyingPrev(true);
    try {
      const prevMonthStr = format(subMonths(monthDate, 1), "yyyy-MM");
      const { data, error } = await supabase
        .from("expenses")
        .select("amount, provider, payment_method, notes, expense_date, expense_categories(name)")
        .gte("expense_date", `${prevMonthStr}-01`)
        .lte("expense_date", `${prevMonthStr}-31`);

      if (error) throw error;
      const prevRows = (data ?? []) as any[];
      if (prevRows.length === 0) {
        toast.info(`No se encontraron gastos registrados en ${prevMonthStr}.`);
        return;
      }

      const next = [...templates];
      let updatedCount = 0;

      for (const exp of prevRows) {
        const expCat = exp.expense_categories?.name || "Otros";
        const expNotes = String(exp.notes || "");
        const expAmount = Number(exp.amount || 0);
        if (expAmount <= 0) continue;

        const cleanNoteName = expNotes
          .replace(/^\[fijo mensual\]\s*/i, "")
          .trim();

        const matchIdx = next.findIndex(
          (t) =>
            (cleanNoteName && norm(t.name) === norm(cleanNoteName)) ||
            (norm(t.categoryName) === norm(expCat) &&
              (norm(expCat) === "arriendo" || norm(expCat) === "nomina"))
        );

        if (matchIdx >= 0) {
          next[matchIdx] = {
            ...next[matchIdx],
            amount: expAmount,
            provider: exp.provider || next[matchIdx].provider,
            paymentMethod: exp.payment_method || next[matchIdx].paymentMethod,
          };
          updatedCount++;
        } else if (expNotes.toLowerCase().includes("[fijo mensual]")) {
          next.push({
            id: generateUUID(),
            name: cleanNoteName || expCat,
            categoryName: expCat,
            provider: exp.provider || "",
            paymentMethod: exp.payment_method || "Transferencia",
            amount: expAmount,
          });
          updatedCount++;
        }
      }

      if (updatedCount === 0) {
        toast.info(
          "No había gastos fijos coincidentes en el mes anterior. Puedes llenar los montos aquí y quedarán guardados para próximos meses."
        );
        return;
      }

      updateTemplates(next);
      setSelectedIds(
        next
          .filter((t) => t.amount > 0 && !isTemplateAlreadyLoadedInMonth(t, monthExpenses))
          .map((t) => t.id)
      );
      toast.success(`Se actualizaron ${updatedCount} monto(s) desde ${prevMonthStr}.`);
    } catch (err: any) {
      toast.error(err?.message || "No se pudo consultar el mes anterior");
    } finally {
      setCopyingPrev(false);
    }
  };

  const actionableTemplates = useMemo(
    () =>
      templates.filter(
        (t) =>
          selectedIds.includes(t.id) &&
          t.amount > 0 &&
          t.name.trim().length > 0 &&
          !loadedMap.get(t.id)
      ),
    [templates, selectedIds, loadedMap]
  );

  const selectedTotal = useMemo(
    () => actionableTemplates.reduce((s, t) => s + Number(t.amount || 0), 0),
    [actionableTemplates]
  );

  const handleLoadSelected = async () => {
    if (actionableTemplates.length === 0) {
      toast.error("Selecciona al menos un gasto fijo con nombre y monto mayor a $0.");
      return;
    }

    setSaving(true);
    try {
      // 1. Consultar categorías existentes y crear las que falten (ej. "Arriendo")
      const { data: existingCats, error: catFetchErr } = await supabase
        .from("expense_categories")
        .select("id, name");
      if (catFetchErr) throw catFetchErr;

      const catIdByNorm = new Map<string, string>();
      for (const c of existingCats ?? []) {
        catIdByNorm.set(norm(c.name), c.id);
      }

      const missingCatNames = Array.from(
        new Set(
          actionableTemplates
            .map((t) => t.categoryName.trim() || "Otros")
            .filter((name) => !catIdByNorm.has(norm(name)))
        )
      );

      for (const catName of missingCatNames) {
        const { data: createdCat, error: createErr } = await supabase
          .from("expense_categories")
          .insert({ name: catName })
          .select("id, name")
          .single();
        if (createErr) throw createErr;
        if (createdCat) {
          catIdByNorm.set(norm(createdCat.name), createdCat.id);
        }
      }

      // 2. Definir fecha segura dentro del mes seleccionado
      const currentMonthStr = format(new Date(), "yyyy-MM");
      const targetDate =
        monthStr === currentMonthStr
          ? format(new Date(), "yyyy-MM-dd")
          : `${monthStr}-01`;

      // 3. Insertar gastos fijos independientes (cash_register_id: null para no alterar caja diaria)
      const rowsToInsert = actionableTemplates.map((t) => ({
        amount: Number(t.amount),
        category_id: catIdByNorm.get(norm(t.categoryName.trim() || "Otros"))!,
        expense_date: targetDate,
        provider: t.provider.trim() || null,
        payment_method: t.paymentMethod || "Transferencia",
        receipt_type: "Recibo",
        notes: `[Fijo mensual] ${t.name.trim()}`,
        cash_register_id: null,
      }));

      const { error: insertErr } = await supabase.from("expenses").insert(rowsToInsert);
      if (insertErr) throw insertErr;

      await Promise.all([
        qc.invalidateQueries({ queryKey: ["expenses"] }),
        qc.invalidateQueries({ queryKey: ["expense-categories"] }),
        qc.invalidateQueries({ queryKey: ["profitability-expenses"] }),
      ]);

      toast.success(
        `Se cargaron ${rowsToInsert.length} gasto(s) fijo(s) en ${monthLabel} por $${Math.round(
          selectedTotal
        ).toLocaleString("es-CO")}.`
      );
      onLoaded?.();
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || "No se pudieron cargar los gastos fijos");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-headline text-xl flex items-center gap-2">
            <CalendarCheck className="h-5 w-5 text-primary" />
            Plantilla de Gastos Fijos Mensuales
          </DialogTitle>
          <DialogDescription>
            Configura tus costos fijos una sola vez (Arriendo, Nómina, Servicios) y cárgalos a{" "}
            <strong className="capitalize text-foreground">{monthLabel}</strong> en un solo clic. Se
            registran sin descontar de la caja del cajero.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Quick toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-secondary/30 p-3 rounded-xl border border-border/60">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Sparkles className="h-4 w-4 text-primary shrink-0" />
              <span>
                Los montos que edites aquí se guardan automáticamente como tu plantilla para los
                próximos meses.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyPreviousMonth}
              disabled={copyingPrev}
              className="rounded-xl h-8 text-xs gap-1.5 shrink-0"
            >
              {copyingPrev ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Traer montos del mes anterior
            </Button>
          </div>

          {/* Template rows */}
          <div className="space-y-2.5">
            {templates.map((tpl) => {
              const alreadyLoaded = !!loadedMap.get(tpl.id);
              const isChecked = !alreadyLoaded && selectedIds.includes(tpl.id);
              return (
                <div
                  key={tpl.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    alreadyLoaded
                      ? "bg-emerald-50/50 border-emerald-200/80"
                      : "bg-card border-border/60"
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    {/* Checkbox + Concepto */}
                    <div className="sm:col-span-4 flex items-center gap-2.5 min-w-0">
                      <Checkbox
                        checked={alreadyLoaded || isChecked}
                        disabled={alreadyLoaded}
                        onCheckedChange={(v) => toggleSelection(tpl.id, v === true)}
                      />
                      <Input
                        value={tpl.name}
                        onChange={(e) =>
                          handleFieldChange(tpl.id, { name: e.target.value })
                        }
                        placeholder="Ej: Arriendo local"
                        className="h-9 text-xs"
                      />
                    </div>

                    {/* Categoría */}
                    <div className="sm:col-span-3 min-w-0">
                      <Select
                        value={tpl.categoryName}
                        onValueChange={(v) =>
                          handleFieldChange(tpl.id, { categoryName: v })
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="Categoría" />
                        </SelectTrigger>
                        <SelectContent>
                          {allCategoryChoices.map((cat) => (
                            <SelectItem key={cat} value={cat} className="text-xs">
                              {cat}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Monto mensual */}
                    <div className="sm:col-span-3 relative min-w-0">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        $
                      </span>
                      <Input
                        type="number"
                        min="0"
                        step="1000"
                        value={tpl.amount || ""}
                        onChange={(e) =>
                          handleFieldChange(tpl.id, {
                            amount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        placeholder="Monto mensual"
                        className="h-9 text-xs pl-6 font-semibold"
                      />
                    </div>

                    {/* Estado + Eliminar */}
                    <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                      {alreadyLoaded ? (
                        <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-0 text-[10px] gap-1 px-2">
                          <CheckCircle2 className="h-3 w-3" />
                          Cargado
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] text-muted-foreground px-2"
                        >
                          Pendiente
                        </Badge>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveTemplate(tpl.id)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                        title="Quitar de la plantilla"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddTemplate}
              className="rounded-xl gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar concepto fijo
            </Button>

            <div className="text-xs text-muted-foreground">
              Total a cargar en <strong className="capitalize">{monthLabel}</strong>:{" "}
              <strong className="text-sm text-foreground">
                ${Math.round(selectedTotal).toLocaleString("es-CO")}
              </strong>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="rounded-xl"
          >
            Cerrar
          </Button>
          <Button
            type="button"
            onClick={handleLoadSelected}
            disabled={saving || actionableTemplates.length === 0}
            className="rounded-xl gap-2"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Cargar {actionableTemplates.length} gasto(s) a{" "}
            <span className="capitalize">{monthLabel}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
