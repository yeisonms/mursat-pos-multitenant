import { useMemo, useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  ArrowDownLeft,
  ArrowUpRight,
  History,
  Loader2,
  PackagePlus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useProductKardexMovements } from "@/hooks/useProducts";
import type { InventoryMovementType, Product } from "@/types/database";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const MOVEMENT_META: Record<
  InventoryMovementType,
  { label: string; badgeClass: string; isEntry: boolean }
> = {
  inventario_inicial: {
    label: "Inventario Inicial",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    isEntry: true,
  },
  compra_entrada: {
    label: "Compra / Entrada",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    isEntry: true,
  },
  venta_salida: {
    label: "Venta POS",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
    isEntry: false,
  },
  reversion_cancelacion: {
    label: "Reversión / Cancelación",
    badgeClass: "bg-teal-100 text-teal-800 border-teal-200",
    isEntry: true,
  },
  merma_desperdicio: {
    label: "Merma / Daño",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
    isEntry: false,
  },
  ajuste_positivo: {
    label: "Ajuste (+)",
    badgeClass: "bg-emerald-100/80 text-emerald-800 border-emerald-200",
    isEntry: true,
  },
  ajuste_negativo: {
    label: "Ajuste (-)",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    isEntry: false,
  },
};

interface ProductKardexPanelProps {
  products: Product[];
  selectedProductId: string | null;
  onSelectProductId: (id: string | null) => void;
  onOpenQuickStock: (product: Product) => void;
}

export function ProductKardexPanel({
  products,
  selectedProductId,
  onSelectProductId,
  onOpenQuickStock,
}: ProductKardexPanelProps) {
  const [movementFilter, setMovementFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const {
    data: movements = [],
    isLoading,
    refetch,
    isFetching,
  } = useProductKardexMovements(selectedProductId, 250);

  const directProducts = useMemo(
    () => products.filter((p) => p.inventory_mode === "direct" && p.track_inventory !== false),
    [products]
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (movementFilter !== "all" && m.movement_type !== movementFilter) return false;
      if (!q) return true;
      const pName = m.products?.name?.toLowerCase() ?? "";
      const pSku = m.products?.sku?.toLowerCase() ?? "";
      const pBarcode = m.products?.barcode?.toLowerCase() ?? "";
      const notes = m.notes?.toLowerCase() ?? "";
      return (
        pName.includes(q) ||
        pSku.includes(q) ||
        pBarcode.includes(q) ||
        notes.includes(q)
      );
    });
  }, [movements, movementFilter, search]);

  const summary = useMemo(() => {
    let entriesQty = 0;
    let exitsQty = 0;
    let totalCostOut = 0;
    for (const m of filtered) {
      const qty = Number(m.quantity || 0);
      if (qty >= 0) {
        entriesQty += qty;
      } else {
        exitsQty += Math.abs(qty);
        totalCostOut += Math.abs(Number(m.total_cost || 0));
      }
    }
    return { entriesQty, exitsQty, totalCostOut };
  }, [filtered]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:px-6 border-b border-border/50 bg-secondary/10 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar producto, código o nota..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-9 rounded-xl bg-background text-sm"
              />
            </div>

            <Select
              value={selectedProductId ?? "all"}
              onValueChange={(v) => onSelectProductId(v === "all" ? null : v)}
            >
              <SelectTrigger className="h-9 w-full sm:w-56 rounded-xl bg-background text-xs">
                <SelectValue placeholder="Todos los productos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los productos ({directProducts.length})</SelectItem>
                {directProducts.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} ({Number(p.stock_quantity ?? 0)} und)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={movementFilter} onValueChange={setMovementFilter}>
              <SelectTrigger className="h-9 w-full sm:w-48 rounded-xl bg-background text-xs">
                <SelectValue placeholder="Tipo de movimiento" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los tipos</SelectItem>
                {(Object.keys(MOVEMENT_META) as InventoryMovementType[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {MOVEMENT_META[key].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {selectedProductId && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onSelectProductId(null)}
                className="h-9 px-2.5 text-xs text-muted-foreground gap-1"
              >
                <X className="h-3.5 w-3.5" />
                Quitar filtro
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedProduct && (
              <Button
                size="sm"
                onClick={() => onOpenQuickStock(selectedProduct)}
                className="h-9 rounded-xl gap-1.5 text-xs"
              >
                <PackagePlus className="h-3.5 w-3.5" />
                Registrar movimiento
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 rounded-xl gap-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Actualizar
            </Button>
          </div>
        </div>

        {/* Mini KPI strip */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-border/60 bg-background px-3 py-2 flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
              Entradas
            </span>
            <span className="text-sm font-bold text-emerald-700">
              +{summary.entriesQty.toLocaleString("es-CO")} und
            </span>
          </div>
          <div className="rounded-xl border border-border/60 bg-background px-3 py-2 flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <ArrowUpRight className="h-3.5 w-3.5 text-indigo-600" />
              Salidas / Ventas
            </span>
            <span className="text-sm font-bold text-indigo-700">
              -{summary.exitsQty.toLocaleString("es-CO")} und
            </span>
          </div>
          <div className="rounded-xl border border-border/60 bg-background px-3 py-2 flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">
              Costo Salidas
            </span>
            <span className="text-sm font-bold text-foreground">
              ${Math.round(summary.totalCostOut).toLocaleString("es-CO")}
            </span>
          </div>
        </div>
      </div>

      {/* Movements Table */}
      <div className="flex-1 overflow-auto">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Loader2 className="h-7 w-7 animate-spin text-primary/50" />
            <p className="text-sm text-muted-foreground">Cargando Kardex de productos...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-2">
            <div className="w-14 h-14 rounded-full bg-secondary/60 flex items-center justify-center mb-1">
              <History className="h-7 w-7 text-muted-foreground/50" />
            </div>
            <h3 className="text-base font-semibold text-foreground">
              Sin movimientos de inventario
            </h3>
            <p className="text-xs text-muted-foreground max-w-sm">
              Aquí aparecerán automáticamente cada entrada de compra, venta en caja, merma o ajuste
              de tus productos con stock directo.
            </p>
          </div>
        ) : (
          <table className="w-full min-w-[760px]">
            <thead className="bg-secondary/30 sticky top-0 z-10 backdrop-blur-sm">
              <tr className="border-b border-border/40 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                <th className="px-5 py-3">Fecha / Hora</th>
                <th className="px-4 py-3">Producto</th>
                <th className="px-4 py-3">Movimiento</th>
                <th className="px-4 py-3 text-right">Cantidad</th>
                <th className="px-4 py-3 text-center">Stock (Ant → Nuevo)</th>
                <th className="px-4 py-3 text-right">Costo Unit.</th>
                <th className="px-4 py-3 text-right">Costo Total</th>
                <th className="px-5 py-3">Notas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30 text-sm">
              {filtered.map((m) => {
                const meta = MOVEMENT_META[m.movement_type] ?? {
                  label: m.movement_type,
                  badgeClass: "bg-secondary text-foreground border-border",
                  isEntry: Number(m.quantity) >= 0,
                };
                const qty = Number(m.quantity || 0);
                const isPositive = qty >= 0;

                return (
                  <tr key={m.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="px-5 py-3 whitespace-nowrap text-xs text-muted-foreground">
                      <div className="font-medium text-foreground">
                        {format(new Date(m.created_at), "dd MMM yyyy", { locale: es })}
                      </div>
                      <div>{format(new Date(m.created_at), "HH:mm")}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground text-xs sm:text-sm">
                        {m.products?.name || "Producto eliminado"}
                      </div>
                      {(m.products?.barcode || m.products?.sku) && (
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {m.products?.barcode || m.products?.sku}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className={`text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </Badge>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-bold whitespace-nowrap ${
                        isPositive ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {isPositive ? `+${qty}` : qty}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap text-xs font-mono text-muted-foreground">
                      <span>{Number(m.previous_stock ?? 0)}</span>
                      <span className="mx-1.5 text-muted-foreground/60">→</span>
                      <span className="font-bold text-foreground">
                        {Number(m.new_stock ?? 0)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap text-xs text-muted-foreground">
                      ${Math.round(Number(m.unit_cost || 0)).toLocaleString("es-CO")}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap text-xs font-semibold text-foreground">
                      ${Math.round(Math.abs(Number(m.total_cost || 0))).toLocaleString("es-CO")}
                    </td>
                    <td className="px-5 py-3 text-xs text-muted-foreground max-w-[220px] truncate">
                      {m.notes || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
