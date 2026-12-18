import { useState, useRef } from "react";
import { Plus, Pencil, Trash2, QrCode, Copy, Download, ExternalLink, CheckCircle2, Printer } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAreas, useCreateArea, useTablesByArea, useUpsertTable, useDeleteTable } from "@/hooks/useTables";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { copyToClipboard, generateUUID } from "@/lib/utils";
import type { Table } from "@/types/database";

const GRID_ROWS = 8;
const GRID_COLS = 10;

export default function TablesPage() {
  const { tenant } = useAuth();
  const { data: areas = [], isLoading: areasLoading } = useAreas();
  const [activeAreaId, setActiveAreaId] = useState<string | null>(null);
  const [newAreaOpen, setNewAreaOpen] = useState(false);
  const [newAreaName, setNewAreaName] = useState("");
  const [qrGridOpen, setQrGridOpen] = useState(false);
  const [copiedTableId, setCopiedTableId] = useState<string | null>(null);
  const singleQrRef = useRef<HTMLDivElement>(null);
  const batchQrGridRef = useRef<HTMLDivElement>(null);
  const createArea = useCreateArea();

  // Auto-select first area
  const selectedAreaId = activeAreaId || (areas.length > 0 ? areas[0].id : null);
  const activeArea = areas.find((a) => a.id === selectedAreaId);

  const { data: tables = [] } = useTablesByArea(selectedAreaId);
  const upsertTable = useUpsertTable();
  const deleteTable = useDeleteTable();

  const [selectedCell, setSelectedCell] = useState<{ x: number; y: number } | null>(null);
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);

  // Form state
  const [formName, setFormName] = useState("");
  const [formShape, setFormShape] = useState<"square" | "round">("square");
  const [formSize, setFormSize] = useState<"small" | "medium">("small");
  const [formCapacity, setFormCapacity] = useState("4");

  const tableAt = (x: number, y: number) =>
    tables.find((t) => t.x_position === x && t.y_position === y);

  const handleCellClick = (x: number, y: number) => {
    const existing = tableAt(x, y);
    if (existing) {
      setSelectedTable(existing);
      setSelectedCell({ x, y });
      setFormName(existing.name);
      setFormShape(existing.shape || "square");
      setFormSize(existing.size_label || "small");
      setFormCapacity(String(existing.capacity));
    } else {
      setSelectedTable(null);
      setSelectedCell({ x, y });
      setFormName("");
      setFormShape("square");
      setFormSize("small");
      setFormCapacity("4");
    }
  };

  const handleSave = async () => {
    if (!selectedAreaId || !selectedCell) return;
    if (!formName.trim()) {
      toast.error("Ingresa el número o nombre de la mesa");
      return;
    }
    try {
      const nextToken =
        selectedTable?.qr_token || generateUUID().replace(/-/g, "").slice(0, 16);
      const saved = await upsertTable.mutateAsync({
        id: selectedTable?.id || generateUUID(),
        name: formName.trim(),
        area_id: selectedAreaId,
        x_position: selectedCell.x,
        y_position: selectedCell.y,
        shape: formShape,
        size_label: formSize,
        capacity: parseInt(formCapacity) || 4,
        qr_token: nextToken,
      });
      toast.success(selectedTable ? "Mesa actualizada" : "Mesa creada");
      setSelectedTable(saved);
    } catch (err: any) {
      console.error("Error guardando mesa:", err);
      toast.error("Error al guardar mesa", {
        description: err?.message || "Verifica tu conexión con Supabase",
      });
    }
  };

  const handleDelete = async () => {
    if (!selectedTable || !selectedAreaId) return;
    try {
      await deleteTable.mutateAsync({ id: selectedTable.id, areaId: selectedAreaId });
      toast.success("Mesa eliminada");
      setSelectedCell(null);
      setSelectedTable(null);
    } catch {
      toast.error("Error al eliminar mesa");
    }
  };

  const handleCreateArea = async () => {
    if (!newAreaName.trim()) return;
    try {
      const area = await createArea.mutateAsync(newAreaName.trim());
      setActiveAreaId(area.id);
      setNewAreaOpen(false);
      setNewAreaName("");
      toast.success("Sala creada");
    } catch {
      toast.error("Error al crear sala");
    }
  };

  const buildTableQrUrl = (table: Table) => {
    const slug = tenant?.slug || "tienda";
    const token = table.qr_token || table.id;
    return `${window.location.origin}/t/${slug}/mesa/${token}`;
  };

  const handleCopyTableUrl = async (table: Table) => {
    const url = buildTableQrUrl(table);
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedTableId(table.id);
      toast.success(`Enlace de Mesa ${table.name} copiado`);
      setTimeout(() => setCopiedTableId(null), 2000);
    }
  };

  const handleDownloadTableQr = (table: Table) => {
    const canvas = singleQrRef.current?.querySelector("canvas");
    if (!canvas) return;
    const pngUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = `QR_Mesa_${table.name}_${tenant?.slug || "negocio"}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintAllQrs = () => {
    const container = batchQrGridRef.current;
    if (!container) return;
    const cards = Array.from(container.querySelectorAll<HTMLElement>("[data-table-qr-card]"));
    if (cards.length === 0) return;

    const itemsHtml = cards
      .map((card) => {
        const tableName = card.getAttribute("data-table-name") || "";
        const canvas = card.querySelector("canvas");
        const imgSrc = canvas ? canvas.toDataURL("image/png") : "";
        return `
          <div style="border:1px solid #d1d5db;border-radius:16px;padding:18px;text-align:center;break-inside:avoid;">
            <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#6b7280;margin-bottom:4px;">${tenant?.name || "Menú y Pedido"}</div>
            <div style="font-size:22px;font-weight:800;margin-bottom:10px;">MESA ${tableName}</div>
            ${imgSrc ? `<img src="${imgSrc}" style="width:180px;height:180px;margin:0 auto 10px;" />` : ""}
            <div style="font-size:12px;color:#374151;font-weight:600;">Escanea para ver el menú o pedir a tu mesa</div>
          </div>
        `;
      })
      .join("");

    const printWin = window.open("", "_blank", "width=900,height=700");
    if (!printWin) {
      toast.error("Permite las ventanas emergentes para imprimir los QRs");
      return;
    }
    printWin.document.write(`
      <html>
        <head>
          <title>QRs de Mesas - ${activeArea?.name || "Sala"}</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; color: #111827; }
            .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
            @media print { body { padding: 8px; } }
          </style>
        </head>
        <body>
          <h2 style="margin-bottom:16px;">${tenant?.name || ""} — ${activeArea?.name || "Mesas"}</h2>
          <div class="grid">${itemsHtml}</div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border gap-3 flex-wrap">
        <h1 className="text-xl font-bold text-foreground">Salas y Mesas</h1>
        <div className="flex items-center gap-2">
          {tables.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => setQrGridOpen(true)}>
              <QrCode className="h-4 w-4 mr-1.5" /> QRs de Mesas
            </Button>
          )}
          <Button size="sm" onClick={() => setNewAreaOpen(true)}>
            <Plus className="h-4 w-4 mr-1" /> Nueva Sala
          </Button>
        </div>
      </div>

      {/* Area Tabs */}
      {areas.length > 0 && (
        <div className="flex items-center gap-0 px-6 border-b border-border bg-muted/30">
          {areas.map((area) => {
            const isActive = area.id === selectedAreaId;
            return (
              <button
                key={area.id}
                onClick={() => {
                  setActiveAreaId(area.id);
                  setSelectedCell(null);
                  setSelectedTable(null);
                }}
                className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  isActive
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {area.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Content: Grid + Inspector */}
      <div className="flex flex-1 overflow-hidden">
        {/* Grid Canvas */}
        <div className="flex-1 p-6 overflow-auto">
          {areasLoading ? (
            <div className="flex items-center justify-center h-full text-muted-foreground">Cargando...</div>
          ) : !selectedAreaId ? (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              Crea una sala para comenzar
            </div>
          ) : (
            <div
              className="grid gap-1"
              style={{
                gridTemplateColumns: `repeat(${GRID_COLS}, 80px)`,
                gridTemplateRows: `repeat(${GRID_ROWS}, 80px)`,
              }}
            >
              {Array.from({ length: GRID_ROWS }).map((_, y) =>
                Array.from({ length: GRID_COLS }).map((_, x) => {
                  const table = tableAt(x, y);
                  const isSelected =
                    selectedCell?.x === x && selectedCell?.y === y;

                  if (table) {
                    return (
                      <button
                        key={`${x}-${y}`}
                        onClick={() => handleCellClick(x, y)}
                        className={`flex items-center justify-center text-lg font-bold text-white transition-all ${
                          table.shape === "round" ? "rounded-full" : "rounded-lg"
                        } ${
                          table.size_label === "medium" ? "scale-105" : ""
                        } ${
                          isSelected
                            ? "ring-4 ring-yellow-400 ring-offset-2 ring-offset-background"
                            : ""
                        }`}
                        style={{
                          backgroundColor: "hsl(var(--muted-foreground))",
                          width: table.size_label === "medium" ? 76 : 64,
                          height: table.size_label === "medium" ? 76 : 64,
                          margin: "auto",
                        }}
                      >
                        {table.name}
                      </button>
                    );
                  }

                  return (
                    <button
                      key={`${x}-${y}`}
                      onClick={() => handleCellClick(x, y)}
                      className={`border border-dashed border-border/50 rounded-md transition-colors hover:bg-muted/40 flex items-center justify-center ${
                        isSelected
                          ? "border-primary bg-primary/10"
                          : ""
                      }`}
                    >
                      {isSelected && !selectedTable && (
                        <Plus className="h-5 w-5 text-muted-foreground" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Inspector Panel */}
        <div className="w-80 border-l border-border bg-card flex flex-col">
          {activeArea && (
            <div className="bg-muted px-4 py-3 font-bold text-sm uppercase tracking-wide text-foreground border-b border-border">
              {activeArea.name}
            </div>
          )}

          <div className="flex-1 p-4 overflow-y-auto">
            {!selectedCell ? (
              <p className="text-sm text-muted-foreground text-center mt-8">
                Selecciona una ubicación o mesa en la cuadrícula
              </p>
            ) : (
              <div className="space-y-4">
                {selectedTable && (
                  <div className="bg-muted rounded-md px-3 py-2 font-bold text-sm text-foreground flex items-center justify-between">
                    <span>MESA {selectedTable.name}</span>
                    <div className="flex gap-1">
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                      <Trash2
                        className="h-3.5 w-3.5 text-destructive cursor-pointer"
                        onClick={handleDelete}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <Label className="text-xs">Número / Nombre</Label>
                    <Input
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="Ej: 21"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Forma</Label>
                    <Select value={formShape} onValueChange={(v) => setFormShape(v as "square" | "round")}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="square">Cuadrada</SelectItem>
                        <SelectItem value="round">Redonda</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Tamaño</Label>
                    <Select value={formSize} onValueChange={(v) => setFormSize(v as "small" | "medium")}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="small">Chica</SelectItem>
                        <SelectItem value="medium">Mediana</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Capacidad (personas)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={formCapacity}
                      onChange={(e) => setFormCapacity(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <Button onClick={handleSave} disabled={upsertTable.isPending}>
                    {upsertTable.isPending ? "Guardando..." : "Guardar"}
                  </Button>
                  {selectedTable && (
                    <Button
                      variant="destructive"
                      onClick={handleDelete}
                      disabled={deleteTable.isPending}
                    >
                      {deleteTable.isPending ? "Eliminando..." : "Eliminar"}
                    </Button>
                  )}
                </div>

                {selectedTable && (
                  <div className="border-t border-border pt-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-foreground">
                      <QrCode className="h-3.5 w-3.5 text-primary" />
                      <span>QR de Mesa (App Comensal)</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Un único QR para que el comensal vea el menú o pida directo a la Mesa {selectedTable.name}.
                    </p>
                    <div
                      ref={singleQrRef}
                      className="p-3 bg-white rounded-xl border border-border flex items-center justify-center"
                    >
                      <QRCodeCanvas
                        value={buildTableQrUrl(selectedTable)}
                        size={156}
                        bgColor="#ffffff"
                        fgColor="#000000"
                        level="M"
                        includeMargin
                      />
                    </div>
                    <Input
                      readOnly
                      value={buildTableQrUrl(selectedTable)}
                      className="bg-muted text-xs font-mono h-8"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-1 text-xs"
                        onClick={() => handleCopyTableUrl(selectedTable)}
                      >
                        {copiedTableId === selectedTable.id ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copiar link
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-1 text-xs"
                        onClick={() => handleDownloadTableQr(selectedTable)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-full gap-1.5 text-xs"
                      asChild
                    >
                      <a href={buildTableQrUrl(selectedTable)} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Probar vista del comensal
                      </a>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Batch Table QRs Dialog */}
      <Dialog open={qrGridOpen} onOpenChange={setQrGridOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>QRs de Mesas — {activeArea?.name || "Sala"}</DialogTitle>
            <DialogDescription>
              Cada mesa tiene un QR único con las opciones Ver Menú Digital y Pedir a mi Mesa.
            </DialogDescription>
          </DialogHeader>

          <div ref={batchQrGridRef} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 py-2">
            {tables.map((t) => {
              const url = buildTableQrUrl(t);
              return (
                <div
                  key={t.id}
                  data-table-qr-card
                  data-table-name={t.name}
                  className="border border-border rounded-xl p-4 bg-card flex flex-col items-center gap-3 text-center"
                >
                  <p className="font-bold text-base">MESA {t.name}</p>
                  <div className="p-2 bg-white rounded-lg border border-border">
                    <QRCodeCanvas value={url} size={140} level="M" includeMargin />
                  </div>
                  <div className="flex gap-2 w-full">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1 text-xs gap-1"
                      onClick={() => handleCopyTableUrl(t)}
                    >
                      <Copy className="h-3 w-3" />
                      Copiar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-xs gap-1"
                      asChild
                    >
                      <a href={url} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setQrGridOpen(false)}>
              Cerrar
            </Button>
            <Button onClick={handlePrintAllQrs} className="gap-2">
              <Printer className="h-4 w-4" />
              Imprimir QRs
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Area Dialog */}
      <Dialog open={newAreaOpen} onOpenChange={setNewAreaOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Nueva Sala</DialogTitle>
            <DialogDescription className="sr-only">Ingresa el nombre para crear una nueva sala o zona de mesas</DialogDescription>
          </DialogHeader>
          <div>
            <Label>Nombre</Label>
            <Input
              value={newAreaName}
              onChange={(e) => setNewAreaName(e.target.value)}
              placeholder="Ej: Terraza"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button onClick={handleCreateArea} disabled={createArea.isPending}>
              {createArea.isPending ? "Creando..." : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
