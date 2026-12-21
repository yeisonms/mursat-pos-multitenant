import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
    useAreas,
    useTablesByArea,
    useMoveTable,
    getAvailableTargetTables,
} from "@/hooks/useTables";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { Order, Table } from "@/types/database";

interface MoveTableDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    sourceTable: Table | null;
    order?: Pick<Order, "id" | "order_number" | "waiter_id"> | null;
    onMoved?: (result: { targetTable: Table; orderId: string }) => void;
}

export function MoveTableDialog({
    open,
    onOpenChange,
    sourceTable,
    order,
    onMoved,
}: MoveTableDialogProps) {
    const { data: areas = [], isLoading: areasLoading } = useAreas();
    const [activeAreaId, setActiveAreaId] = useState<string | null>(null);

    // Al abrir el diálogo, iniciar siempre en la sala de la mesa origen
    useEffect(() => {
        if (open) {
            setActiveAreaId(sourceTable?.area_id ?? null);
        }
    }, [open, sourceTable?.area_id]);

    // Set default active area when areas load
    const selectedAreaId = activeAreaId || (areas.length > 0 ? areas[0].id : null);

    const { data: tables = [], isLoading: tablesLoading } = useTablesByArea(selectedAreaId);
    const tableIds = useMemo(() => tables.map((t) => t.id), [tables]);

    // Consultar órdenes abiertas REALES del área para no depender de tables.status obsoleto
    const { data: areaActiveOrders = [], isLoading: activeOrdersLoading } = useQuery<
        Array<{ id: string; table_id: string | null }>
    >({
        queryKey: ["move-table-active-orders", selectedAreaId, tableIds],
        enabled: open && tableIds.length > 0,
        staleTime: 0,
        refetchOnMount: "always",
        queryFn: async () => {
            const { data, error } = await supabase
                .from("orders")
                .select("id, table_id")
                .in("table_id", tableIds)
                .neq("status", "cerrado")
                .neq("status", "cancelado");
            if (error) throw error;
            return (data ?? []) as Array<{ id: string; table_id: string | null }>;
        },
    });

    const moveTable = useMoveTable();

    // Mesas realmente disponibles (sin órdenes abiertas, no reservadas y distintas al origen)
    const freeTables = useMemo(
        () => getAvailableTargetTables(tables, areaActiveOrders, sourceTable?.id ?? null),
        [tables, areaActiveOrders, sourceTable?.id]
    );

    const handleTableSelect = async (targetTable: Table) => {
        const orderIdToMove = order?.id || sourceTable?.current_order_id;
        const waiterIdToMove = order?.waiter_id ?? sourceTable?.current_waiter_id ?? null;

        if (!sourceTable || !orderIdToMove) {
            toast.error("No se encontró una orden activa para trasladar.");
            return;
        }
        if (targetTable.id === sourceTable.id) {
            return;
        }

        try {
            await moveTable.mutateAsync({
                sourceTableId: sourceTable.id,
                targetTableId: targetTable.id,
                orderId: orderIdToMove,
                waiterId: waiterIdToMove,
                sourceAreaId: sourceTable.area_id!,
                targetAreaId: targetTable.area_id!,
                sourcePrintedControl: Boolean(sourceTable.printed_control),
            });

            toast.success(`Pedido trasladado a Mesa ${targetTable.name}`);
            onMoved?.({ targetTable, orderId: orderIdToMove });
            onOpenChange(false);
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } catch (err: any) {
            toast.error(err?.message || "Error al trasladar la mesa");
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md max-h-[90vh] flex flex-col p-0 overflow-hidden gap-0">
                <DialogHeader className="p-6 pb-4 border-b">
                    <DialogTitle className="text-xl">
                        Trasladar Mesa {sourceTable?.name}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground mt-1">
                        {order?.order_number
                            ? `Orden #${order.order_number} · `
                            : ""}
                        Selecciona una mesa disponible (color verde) para mover este pedido.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-hidden flex flex-col bg-secondary/5">
                    {/* Areas Tab List */}
                    {areas.length > 0 && (
                        <div className="flex items-center gap-2 px-6 py-3 border-b bg-background overflow-x-auto shrink-0">
                            {areas.map((area) => {
                                const isActive = area.id === selectedAreaId;
                                return (
                                    <button
                                        key={area.id}
                                        onClick={() => setActiveAreaId(area.id)}
                                        className={`px-4 py-1.5 text-sm font-semibold rounded-full transition-all whitespace-nowrap ${isActive
                                            ? "bg-primary text-primary-foreground shadow-sm"
                                            : "bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                            }`}
                                    >
                                        {area.name}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* Tables Grid */}
                    <div className="flex-1 overflow-y-auto p-6">
                        {areasLoading || tablesLoading || activeOrdersLoading ? (
                            <div className="flex justify-center p-8">
                                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                            </div>
                        ) : freeTables.length === 0 ? (
                            <div className="text-center py-12 text-muted-foreground">
                                No hay mesas libres en esta área.
                            </div>
                        ) : (
                            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                                {freeTables.map((table) => (
                                    <button
                                        key={table.id}
                                        onClick={() => handleTableSelect(table)}
                                        disabled={moveTable.isPending}
                                        className={`flex flex-col items-center justify-center gap-1 text-white font-bold aspect-square transition-all hover:scale-105 active:scale-95 shadow-sm ${table.shape === "round" ? "rounded-full" : "rounded-2xl"
                                            } ${moveTable.isPending ? "opacity-50 cursor-not-allowed" : ""}`}
                                        style={{
                                            backgroundColor: "#10b981", // Emerald 500
                                        }}
                                    >
                                        <span className="text-xl leading-none">{table.name}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
