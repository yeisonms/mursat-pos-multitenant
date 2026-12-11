import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  addMonths,
  endOfMonth,
  format,
  startOfMonth,
  subMonths,
} from "date-fns";
import { es } from "date-fns/locale";
import {
  AlertTriangle,
  Ban,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Loader2,
  Search,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  computeVoidAuditSummary,
  exportVoidAuditToExcel,
} from "@/lib/enterpriseReports";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { toast } from "sonner";
import type { Order } from "@/types/database";

const CHANNEL_LABELS: Record<string, string> = {
  recoger: "Mostrador",
  mesa: "Mesas",
  domicilio: "Domicilio",
};

function formatMoney(value: number): string {
  const num = Math.round(Number(value || 0));
  return `$${Math.abs(num).toLocaleString("es-CO")}`;
}

export default function VoidAuditTab() {
  const { tenant, tenantId } = useAuth();
  const [monthStr, setMonthStr] = useState(() => format(new Date(), "yyyy-MM"));
  const [channelFilter, setChannelFilter] = useState("all");
  const [responsibleFilter, setResponsibleFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const { monthDate, fromDate, toDate, monthLabel } = useMemo(() => {
    const [y, m] = monthStr.split("-").map(Number);
    const d = new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
    return {
      monthDate: d,
      fromDate: startOfMonth(d),
      toDate: endOfMonth(d),
      monthLabel: format(d, "MMMM yyyy", { locale: es }),
    };
  }, [monthStr]);

  const { data: orders = [], isLoading } = useQuery<Order[]>({
    queryKey: ["void-audit-orders", tenantId ?? "none", monthStr],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, order_number, status, type, total_amount, waiter_id, delivery_person_id, client_name, payment_method, rejection_reason, created_at, closed_at"
        )
        .eq("tenant_id", tenantId)
        .gte("created_at", fromDate.toISOString())
        .lte("created_at", toDate.toISOString())
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Order[];
    },
    refetchOnMount: "always",
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ["all-profiles", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("tenant_id", tenantId);
      if (error) throw error;
      return (data ?? []) as { id: string; full_name: string }[];
    },
  });

  const profileMap = useMemo(
    () => Object.fromEntries(profiles.map((p) => [p.id, p.full_name])),
    [profiles]
  );

  const summary = useMemo(
    () => computeVoidAuditSummary(orders, profileMap),
    [orders, profileMap]
  );

  const visibleOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return summary.cancelledOrders.filter((o) => {
      if (channelFilter !== "all" && o.type !== channelFilter) return false;
      const respId = o.waiter_id || o.delivery_person_id || "sin_asignar";
      if (responsibleFilter !== "all" && respId !== responsibleFilter) return false;
      if (q) {
        const respName =
          respId === "sin_asignar"
            ? "sin responsable"
            : (profileMap[respId] || "sin responsable").toLowerCase();
        const reason = (o.rejection_reason || "").toLowerCase();
        const client = (o.client_name || "").toLowerCase();
        const num = String(o.order_number);
        if (
          !num.includes(q) &&
          !reason.includes(q) &&
          !client.includes(q) &&
          !respName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    summary.cancelledOrders,
    channelFilter,
    responsibleFilter,
    searchTerm,
    profileMap,
  ]);

  const topReason = summary.byReason[0];
  const topChannel = summary.byChannel[0];

  const handleExportExcel = () => {
    if (visibleOrders.length === 0) {
      toast.info("No hay órdenes anuladas con los filtros actuales para exportar.");
      return;
    }
    try {
      exportVoidAuditToExcel(visibleOrders, profileMap, monthLabel, tenant?.name);
      toast.success("Auditoría de anulaciones exportada a Excel");
    } catch {
      toast.error("No se pudo generar el archivo de Excel.");
    }
  };

  return (
    <div className="flex flex-col h-full overflow-auto bg-background">
      {/* Header + Selector de Mes */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-border bg-card">
        <div>
          <h1 className="text-sm font-bold tracking-tight uppercase text-foreground flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-600" />
            Auditoría de Anulaciones y Devoluciones
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Control antifraude de órdenes canceladas, montos revertidos, responsables y motivos
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-border bg-background">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-l-xl"
              onClick={() => setMonthStr(format(subMonths(monthDate, 1), "yyyy-MM"))}
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-3 text-xs font-bold capitalize min-w-[125px] text-center">
              {monthLabel}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-r-xl"
              onClick={() => setMonthStr(format(addMonths(monthDate, 1), "yyyy-MM"))}
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-8 text-xs gap-1.5 rounded-xl border-emerald-600/40 text-emerald-700 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Exportar Excel
          </Button>
        </div>
      </div>

      <div className="p-4 space-y-4 max-w-7xl w-full mx-auto">
        {/* 4 Tarjetas KPI */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Órdenes Anuladas
            </p>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl font-extrabold text-rose-600 tabular-nums">
                {summary.voidCount}
              </span>
              <Badge variant="outline" className="text-[11px] font-bold">
                {summary.voidRatePercent.toFixed(1)}% de {summary.totalOrdersCount}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Tasa de anulación sobre el total del mes
            </p>
          </div>

          <div className="rounded-2xl border border-rose-200/70 bg-rose-50/40 p-4 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
              Monto Total Anulado
            </p>
            <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
              {formatMoney(summary.totalVoidedAmount)}
            </p>
            <p className="text-[11px] text-rose-700/80 mt-1">
              Descontado de ventas y revertido en Kardex
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Motivo Principal
            </p>
            <p className="text-sm font-bold text-foreground mt-1.5 line-clamp-1">
              {topReason ? topReason.reason : "Sin anulaciones"}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">
              {topReason
                ? `${topReason.count} orden(es) · ${formatMoney(topReason.amount)}`
                : "Mes limpio sin anulaciones"}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Canal con Más Anulaciones
            </p>
            <p className="text-sm font-bold text-foreground mt-1.5">
              {topChannel ? topChannel.label : "Ninguno"}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">
              {topChannel
                ? `${topChannel.count} orden(es) · ${formatMoney(topChannel.amount)}`
                : "Sin registros en el período"}
            </p>
          </div>
        </div>

        {/* Resumen por Responsable */}
        {summary.byResponsible.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-primary" />
                Resumen por Responsable / Usuario Asignado
              </h2>
              <span className="text-[11px] text-muted-foreground">
                Clic para filtrar en la tabla
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {summary.byResponsible.map((resp) => {
                const isSelected = responsibleFilter === resp.id;
                return (
                  <button
                    key={resp.id}
                    type="button"
                    onClick={() =>
                      setResponsibleFilter((cur) => (cur === resp.id ? "all" : resp.id))
                    }
                    className={`rounded-xl border px-3 py-1.5 text-xs transition-all flex items-center gap-2 ${
                      isSelected
                        ? "border-primary bg-primary/10 text-primary font-bold"
                        : "border-border bg-background hover:border-primary/40 text-foreground"
                    }`}
                  >
                    <span className="font-semibold">{resp.name}</span>
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                      {resp.count}
                    </Badge>
                    <span className="text-rose-600 font-bold tabular-nums">
                      {formatMoney(resp.amount)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Filtros de tabla */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Buscar por # orden, motivo, cliente o responsable..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 pl-8 text-xs rounded-xl bg-card"
            />
          </div>

          <Select value={channelFilter} onValueChange={setChannelFilter}>
            <SelectTrigger className="h-9 w-full sm:w-[160px] text-xs rounded-xl bg-card">
              <SelectValue placeholder="Canal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los canales</SelectItem>
              <SelectItem value="recoger">Mostrador</SelectItem>
              <SelectItem value="mesa">Mesas</SelectItem>
              <SelectItem value="domicilio">Domicilio</SelectItem>
            </SelectContent>
          </Select>

          <Select value={responsibleFilter} onValueChange={setResponsibleFilter}>
            <SelectTrigger className="h-9 w-full sm:w-[190px] text-xs rounded-xl bg-card">
              <SelectValue placeholder="Responsable" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los responsables</SelectItem>
              {summary.byResponsible.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name} ({r.count})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Tabla cronológica de órdenes anuladas */}
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : visibleOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                <Ban className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                No hay órdenes anuladas en {monthLabel}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Cuando se anule una venta o devolución en este período aparecerá aquí con su motivo y monto.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="text-[11px]">
                    <TableHead className="pl-4"># Orden</TableHead>
                    <TableHead>Fecha y Hora</TableHead>
                    <TableHead>Canal</TableHead>
                    <TableHead>Responsable</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Motivo registrado</TableHead>
                    <TableHead className="text-right pr-4">Monto Anulado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleOrders.map((o) => {
                    const respId = o.waiter_id || o.delivery_person_id || "";
                    const respName = respId
                      ? profileMap[respId] || "Sin responsable"
                      : "Sin responsable";
                    const reason = o.rejection_reason?.trim();
                    return (
                      <TableRow key={o.id} className="text-xs">
                        <TableCell className="font-mono font-bold pl-4">
                          #{o.order_number}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {format(new Date(o.created_at), "dd/MM/yy HH:mm")}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {CHANNEL_LABELS[o.type] ?? o.type}
                          </Badge>
                        </TableCell>
                        <TableCell>{respName}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {o.client_name?.trim() || "Mostrador / General"}
                        </TableCell>
                        <TableCell className="max-w-xs">
                          {reason ? (
                            <span className="inline-flex items-center gap-1.5 text-rose-700 font-medium">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              {reason}
                            </span>
                          ) : (
                            <span className="text-muted-foreground italic">
                              Sin motivo registrado
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right pr-4 font-bold text-rose-600 tabular-nums">
                          {formatMoney(o.total_amount)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
