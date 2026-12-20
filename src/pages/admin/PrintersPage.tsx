import { useEffect, useState } from "react";
import { usePrinters, useUpdatePrinter, useCreatePrinter, useDeletePrinter } from "@/hooks/usePrinters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  Printer,
  Wifi,
  Usb,
  Bluetooth,
  Loader2,
  CheckCircle2,
  XCircle,
  Save,
  Plus,
  Trash2,
  MonitorCheck,
  Receipt,
  FileText,
  RefreshCw,
} from "lucide-react";
import { PRINT_MODE_KEY, getPrintModeKey } from "@/components/PrintListener";
import {
  buildTestEscPosPayload,
  fetchLocalWindowsPrinters,
  getReceiptOutputMode,
  getReceiptPaperWidth,
  normalizeConnectionType,
  normalizePaperWidth,
  sendViaWindowsProxy,
  setReceiptOutputMode,
  setReceiptPaperWidth,
  type ReceiptOutputMode,
  type WindowsPrinterInfo,
} from "@/lib/printService";
import { printThermalTestReceipt } from "@/lib/printableSummary";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type {
  Printer as PrinterRecord,
  PrinterConnectionType,
  PrinterPaperWidth,
} from "@/types/database";

type TestStatus = "idle" | "testing" | "success" | "error";

interface PrinterEditState {
  ip: string;
  port: string;
  device_name: string;
  paper_width: PrinterPaperWidth;
  connection_type: PrinterConnectionType;
  auto_cut: boolean;
}

const CONNECTION_LABELS: Record<PrinterConnectionType, string> = {
  network: "Red LAN / IP",
  usb_windows: "USB Windows (Proxy)",
  usb_browser: "USB PC (Navegador)",
  bluetooth_rawbt: "Bluetooth / RawBT",
};

export default function PrintersPage() {
  const { tenantId, tenant, modules, hasModule, refreshProfile } = useAuth();
  const storageKey = getPrintModeKey(tenantId);
  const { data: printers = [], isLoading } = usePrinters();
  const updatePrinter = useUpdatePrinter();
  const createPrinter = useCreatePrinter();
  const deletePrinter = useDeletePrinter();

  const [printMode, setPrintMode] = useState(
    () =>
      localStorage.getItem(storageKey) === "enabled" ||
      (!tenantId && localStorage.getItem(PRINT_MODE_KEY) === "enabled")
  );
  const [receiptOutputMode, setReceiptOutputModeState] = useState<ReceiptOutputMode>(
    () => getReceiptOutputMode(tenantId)
  );
  const [paperWidth, setPaperWidthState] = useState<PrinterPaperWidth>(
    () => getReceiptPaperWidth(tenantId, tenant?.settings)
  );
  const [savingPaperWidth, setSavingPaperWidth] = useState(false);
  const [autoPrintReceipt, setAutoPrintReceipt] = useState<boolean>(
    () => hasModule("auto_impresion_recibo")
  );
  const [savingAutoPrint, setSavingAutoPrint] = useState(false);
  const [isClearingQueue, setIsClearingQueue] = useState(false);

  // Impresoras Windows detectadas vía print-proxy v2.0
  const [detectedWindowsPrinters, setDetectedWindowsPrinters] = useState<WindowsPrinterInfo[]>([]);
  const [detectingPrinters, setDetectingPrinters] = useState(false);

  useEffect(() => {
    setAutoPrintReceipt(hasModule("auto_impresion_recibo"));
  }, [modules.auto_impresion_recibo, hasModule]);

  useEffect(() => {
    setReceiptOutputModeState(getReceiptOutputMode(tenantId));
    setPaperWidthState(getReceiptPaperWidth(tenantId, tenant?.settings));
  }, [tenantId, tenant?.settings]);

  const handleDetectWindowsPrinters = async () => {
    setDetectingPrinters(true);
    try {
      const result = await fetchLocalWindowsPrinters();
      if (!result.ok) {
        toast.error("No se pudieron detectar impresoras", {
          description: result.error,
        });
        return;
      }
      setDetectedWindowsPrinters(result.printers);
      if (result.printers.length === 0) {
        toast.warning("El proxy respondió pero no encontró impresoras instaladas en este PC.");
      } else {
        toast.success(`${result.printers.length} impresora(s) detectada(s) en Windows`, {
          description: "Haz clic en la impresora deseada para seleccionarla.",
        });
      }
    } finally {
      setDetectingPrinters(false);
    }
  };

  const handlePaperWidthChange = async (nextWidth: PrinterPaperWidth) => {
    setPaperWidthState(nextWidth);
    setReceiptPaperWidth(tenantId, nextWidth);

    const widthLabel =
      nextWidth === "58mm"
        ? "58 mm — Térmica compacta USB / Bluetooth (32 columnas)"
        : "80 mm — Térmica estándar (48 columnas)";

    if (!tenant) {
      toast.success("Ancho de papel actualizado", { description: widthLabel });
      return;
    }

    setSavingPaperWidth(true);
    try {
      const nextSettings = {
        ...(tenant.settings || {}),
        paper_width: nextWidth,
      };
      const { error } = await supabase
        .from("tenants")
        .update({
          settings: nextSettings,
          updated_at: new Date().toISOString(),
        })
        .eq("id", tenant.id);
      if (error) throw error;
      await refreshProfile();
      toast.success("Ancho de papel guardado", { description: widthLabel });
    } catch {
      toast.success("Ancho de papel aplicado en este equipo", {
        description: `${widthLabel}. No se pudo sincronizar con la nube en este momento.`,
      });
    } finally {
      setSavingPaperWidth(false);
    }
  };

  const handleAutoPrintToggle = async (checked: boolean) => {
    if (!tenant) return;
    setAutoPrintReceipt(checked);
    setSavingAutoPrint(true);
    try {
      const nextModules = {
        ...modules,
        auto_impresion_recibo: checked,
      };
      const { error } = await supabase
        .from("tenants")
        .update({
          active_modules: nextModules,
          updated_at: new Date().toISOString(),
        })
        .eq("id", tenant.id);
      if (error) throw error;
      await refreshProfile();
      toast.success(
        checked
          ? "Impresión automática de recibos ACTIVADA"
          : "Impresión automática de recibos DESACTIVADA",
        {
          description: checked
            ? "Al cobrar, el switch de recibo vendrá encendido por defecto (puedes apagarlo en una venta puntual)."
            : "Al cobrar no se abrirá ventana ni saldrá papel; solo imprime cuando el cliente lo solicite o desde Ventas.",
        }
      );
    } catch (err: any) {
      setAutoPrintReceipt(!checked);
      toast.error(err?.message || "No se pudo guardar la configuración de impresión automática.");
    } finally {
      setSavingAutoPrint(false);
    }
  };

  const handleReceiptOutputChange = (nextMode: ReceiptOutputMode) => {
    setReceiptOutputMode(tenantId, nextMode);
    setReceiptOutputModeState(nextMode);
    const label =
      nextMode === "thermal_queue"
        ? "Solo impresora térmica (cola print_jobs / PrintListener)"
        : nextMode === "browser"
        ? `Solo navegador ${paperWidth} (USB / PDF)`
        : `Automática (Térmica proxy si existe, si no navegador ${paperWidth})`;
    toast.success("Salida de recibos actualizada", { description: label });
  };

  const handlePrintModeToggle = (checked: boolean) => {
    const value = checked ? "enabled" : "disabled";
    localStorage.setItem(storageKey, value);
    if (!tenantId) {
      localStorage.setItem(PRINT_MODE_KEY, value);
    }
    setPrintMode(checked);
    window.dispatchEvent(new CustomEvent("tueta_print_mode_changed", { detail: value }));
    toast.success(checked ? "✅ Modo Impresión Activado" : "🔕 Modo Impresión Desactivado", {
      description: checked
        ? "Este equipo recibirá e imprimirá los tickets de este negocio."
        : "Este equipo no procesará trabajos de impresión.",
    });
  };

  const handleClearPrintQueue = async () => {
    if (!confirm("¿Deseas cancelar todos los tickets pendientes acumulados en la cola de impresión?")) return;
    setIsClearingQueue(true);
    try {
      const { error } = await supabase
        .from("print_jobs")
        .update({ status: "cancelled" })
        .eq("status", "pending");
      if (error) throw error;
      toast.success("Cola de impresión limpiada", {
        description: "Se han cancelado todos los tickets pendientes acumulados.",
      });
    } catch (err: any) {
      toast.error("Error al limpiar la cola: " + err.message);
    } finally {
      setIsClearingQueue(false);
    }
  };

  const handleTestBrowserReceipt = (targetWidth: PrinterPaperWidth, printerName?: string) => {
    const ok = printThermalTestReceipt({
      businessName: tenant?.name || "PRUEBA DE IMPRESION",
      paperWidth: targetWidth,
      printerName,
    });
    if (!ok) {
      toast.warning("Permite ventanas emergentes en el navegador para imprimir la prueba.");
    } else {
      toast.success(`Enviando prueba ${targetWidth}...`);
    }
  };

  const [edits, setEdits] = useState<Record<string, PrinterEditState>>({});
  const [testStatus, setTestStatus] = useState<Record<string, TestStatus>>({});

  // Create Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [newPrinter, setNewPrinter] = useState<{
    name: string;
    ip_address: string;
    port: string;
    device_name: string;
    paper_width: PrinterPaperWidth;
    connection_type: PrinterConnectionType;
    auto_cut: boolean;
  }>({
    name: "",
    ip_address: "",
    port: "9100",
    device_name: "",
    paper_width: "80mm",
    connection_type: "usb_windows",
    auto_cut: true,
  });
  const [isCreating, setIsCreating] = useState(false);

  const getDefaultEdit = (printer: PrinterRecord): PrinterEditState => {
    const width = normalizePaperWidth(printer.paper_width);
    return {
      ip: printer.ip_address || "",
      port: String(printer.port || 9100),
      device_name: printer.device_name || "",
      paper_width: width,
      connection_type: normalizeConnectionType(printer.connection_type),
      auto_cut: typeof printer.auto_cut === "boolean" ? printer.auto_cut : width !== "58mm",
    };
  };

  const getEdit = (printer: PrinterRecord): PrinterEditState => {
    return edits[printer.id] ?? getDefaultEdit(printer);
  };

  const setEdit = <K extends keyof PrinterEditState>(
    printer: PrinterRecord,
    field: K,
    value: PrinterEditState[K]
  ) => {
    setEdits((prev) => {
      const base = prev[printer.id] ?? getDefaultEdit(printer);
      return { ...prev, [printer.id]: { ...base, [field]: value } };
    });
    setTestStatus((prev) => ({ ...prev, [printer.id]: "idle" }));
  };

  const handleSave = async (printer: PrinterRecord) => {
    const edit = edits[printer.id];
    if (!edit) return;
    if (edit.connection_type === "network" && !edit.ip.trim()) {
      toast.error("Ingresa una dirección IP válida para impresoras de red.");
      return;
    }
    if (edit.connection_type === "usb_windows" && !edit.device_name.trim()) {
      toast.error("Indica o detecta el nombre exacto de la impresora en Windows.");
      return;
    }
    try {
      const result = await updatePrinter.mutateAsync({
        id: printer.id,
        ip_address: edit.connection_type === "network" ? edit.ip.trim() : edit.ip.trim() || null,
        port: parseInt(edit.port) || 9100,
        device_name:
          edit.connection_type === "usb_windows" ? edit.device_name.trim() : edit.device_name.trim() || null,
        paper_width: edit.paper_width,
        connection_type: edit.connection_type,
        auto_cut: edit.auto_cut,
      });
      setEdits((prev) => {
        const next = { ...prev };
        delete next[printer.id];
        return next;
      });
      if (result.schemaPending) {
        toast.warning("Falta ejecutar 14_printer_profiles_58mm_80mm.sql en Supabase", {
          description: "Ejecuta esa migración para guardar el perfil USB Windows / 58mm en la base de datos.",
        });
      } else {
        toast.success("Impresora actualizada");
      }
    } catch (e: any) {
      console.error("[PrintersPage] Save error:", e);
      toast.error(e.message);
    }
  };

  const handleCreate = async () => {
    if (!newPrinter.name.trim()) {
      toast.error("El nombre de la estación es requerido");
      return;
    }
    if (newPrinter.connection_type === "network" && !newPrinter.ip_address.trim()) {
      toast.error("La dirección IP es requerida para impresoras de red LAN");
      return;
    }
    if (newPrinter.connection_type === "usb_windows" && !newPrinter.device_name.trim()) {
      toast.error("Selecciona o escribe el nombre exacto de la impresora en Windows");
      return;
    }
    setIsCreating(true);
    try {
      const result = await createPrinter.mutateAsync({
        name: newPrinter.name.trim(),
        ip_address:
          newPrinter.connection_type === "network"
            ? newPrinter.ip_address.trim()
            : newPrinter.ip_address.trim() || null,
        port: parseInt(newPrinter.port) || 9100,
        device_name:
          newPrinter.connection_type === "usb_windows"
            ? newPrinter.device_name.trim()
            : null,
        paper_width: newPrinter.paper_width,
        connection_type: newPrinter.connection_type,
        auto_cut: newPrinter.auto_cut,
      });
      if (result.schemaPending) {
        toast.warning("Impresora creada (ejecuta 14_printer_profiles_58mm_80mm.sql para guardar perfil)", {
          description: "Ejecuta la migración SQL actualizada para habilitar usb_windows y device_name.",
        });
      } else {
        toast.success("Impresora creada exitosamente");
      }
      setCreateOpen(false);
      setNewPrinter({
        name: "",
        ip_address: "",
        port: "9100",
        device_name: "",
        paper_width: "80mm",
        connection_type: "usb_windows",
        auto_cut: true,
      });
    } catch (e: any) {
      toast.error("Error al crear impresora: " + e.message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`¿Estás seguro de que deseas eliminar la impresora "${name}"?`)) return;
    try {
      await deletePrinter.mutateAsync(id);
      toast.success("Impresora eliminada");
    } catch (e: any) {
      toast.error("Error al eliminar: " + e.message);
    }
  };

  const handleTest = async (printer: PrinterRecord, edit: PrinterEditState) => {
    if (edit.connection_type === "usb_browser") {
      handleTestBrowserReceipt(edit.paper_width, printer.name);
      setTestStatus((prev) => ({ ...prev, [printer.id]: "success" }));
      return;
    }

    if (edit.connection_type === "network" && !edit.ip.trim()) {
      toast.error("Ingresa una IP");
      return;
    }

    if (edit.connection_type === "usb_windows" && !edit.device_name.trim()) {
      toast.error("Indica o detecta el nombre de la impresora en Windows");
      return;
    }

    setTestStatus((prev) => ({ ...prev, [printer.id]: "testing" }));

    try {
      const payload = buildTestEscPosPayload(printer.name, edit.paper_width, edit.auto_cut);

      if (edit.connection_type === "usb_windows") {
        await sendViaWindowsProxy(payload, edit.device_name.trim());
      } else if (/Android/i.test(navigator.userAgent) || edit.connection_type === "bluetooth_rawbt") {
        let binary = "";
        for (let i = 0; i < payload.length; i++) {
          binary += String.fromCharCode(payload[i]);
        }
        const base64 = btoa(binary);
        window.location.href = `rawbt:base64,${base64}`;
      } else {
        const portNum = parseInt(edit.port) || 9100;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);

        await fetch(`http://localhost:8081/print`, {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-Printer-IP": edit.ip.trim(),
            "X-Printer-Port": portNum.toString(),
          },
          body: new Blob([payload as any]),
          signal: controller.signal,
        }).then((res) => {
          if (!res.ok) throw new Error("Error en proxy");
        });

        clearTimeout(timeout);
      }

      setTestStatus((prev) => ({ ...prev, [printer.id]: "success" }));
      toast.success(`Datos de prueba (${edit.paper_width}) enviados a ${printer.name}`);
    } catch {
      setTestStatus((prev) => ({ ...prev, [printer.id]: "error" }));
      if (edit.connection_type !== "usb_windows") {
        toast.error("Error de conexión", {
          description: "Verifica que la IP y el puerto sean correctos y que la impresora esté encendida.",
        });
      }
    }
  };

  const statusIcon = (s: TestStatus, connType: PrinterConnectionType) => {
    if (s === "testing") return <Loader2 className="h-4 w-4 animate-spin text-primary" />;
    if (s === "success") return <CheckCircle2 className="h-4 w-4 text-green-600" />;
    if (s === "error") return <XCircle className="h-4 w-4 text-destructive" />;
    if (connType === "usb_browser" || connType === "usb_windows") {
      return <Usb className="h-4 w-4 text-muted-foreground" />;
    }
    if (connType === "bluetooth_rawbt") return <Bluetooth className="h-4 w-4 text-muted-foreground" />;
    return <Wifi className="h-4 w-4 text-muted-foreground" />;
  };

  const connectionBadgeIcon = (connType: PrinterConnectionType) => {
    if (connType === "usb_browser" || connType === "usb_windows") {
      return <Usb className="h-3 w-3" />;
    }
    if (connType === "bluetooth_rawbt") return <Bluetooth className="h-3 w-3" />;
    return <Wifi className="h-3 w-3" />;
  };

  const renderWindowsPrinterPicker = (
    currentValue: string,
    onSelect: (printerName: string) => void
  ) => (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="text-xs font-medium text-muted-foreground">
          Nombre exacto de la impresora en Windows
        </Label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleDetectWindowsPrinters}
          disabled={detectingPrinters}
          className="h-7 text-xs gap-1.5"
        >
          {detectingPrinters ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <RefreshCw className="h-3 w-3" />
          )}
          Detectar impresoras de este PC
        </Button>
      </div>
      <Input
        placeholder="Ej: POS58 Printer"
        value={currentValue}
        onChange={(e) => onSelect(e.target.value)}
        className="h-9"
      />
      {detectedWindowsPrinters.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {detectedWindowsPrinters.map((wp) => {
            const selected = currentValue.trim() === wp.name;
            return (
              <button
                key={wp.name}
                type="button"
                onClick={() => onSelect(wp.name)}
                className={`text-[11px] rounded-md border px-2 py-1 transition-colors text-left ${
                  selected
                    ? "border-primary bg-primary/10 text-primary font-semibold"
                    : "border-border bg-muted/30 hover:bg-muted text-foreground"
                }`}
              >
                <span>{wp.name}</span>
                {wp.portName ? (
                  <span className="text-muted-foreground ml-1">({wp.portName})</span>
                ) : null}
                {wp.isDefault ? (
                  <span className="ml-1 text-emerald-700 dark:text-emerald-400">• Predet.</span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Impresoras</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Configura el tamaño de papel (80mm o 58mm) y registra impresoras térmicas de red, USB Windows (Proxy), USB Navegador o Bluetooth.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="gap-2 whitespace-nowrap">
          <Plus className="h-4 w-4" /> Nueva Impresora
        </Button>
      </div>

      {/* Print Mode Toggle Card */}
      <Card className={`border-2 transition-colors ${printMode ? "border-green-500/60 bg-green-50/50 dark:bg-green-950/20" : "border-muted"}`}>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <MonitorCheck className={`h-5 w-5 ${printMode ? "text-green-600" : "text-muted-foreground"}`} />
            Este equipo es la Caja / Servidor de Impresión
          </CardTitle>
          <CardDescription>
            Actívalo <strong>solo en el PC principal</strong> donde está conectada la impresora (Red LAN,{" "}
            <strong>USB Windows con print-proxy</strong> o <strong>USB Navegador con --kiosk-printing</strong>)
            para que también salgan automáticamente las comandas y recibos enviados desde celulares.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Switch
                id="print-mode"
                checked={printMode}
                onCheckedChange={handlePrintModeToggle}
              />
              <Label htmlFor="print-mode" className={`font-semibold ${printMode ? "text-green-700 dark:text-green-400" : "text-muted-foreground"}`}>
                {printMode ? "ACTIVO — Escuchando comandas y recibos" : "INACTIVO — No imprimirá trabajos en este equipo"}
              </Label>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={isClearingQueue}
              onClick={handleClearPrintQueue}
              className="text-xs text-muted-foreground hover:text-destructive hover:border-destructive/40 gap-1.5 self-start sm:self-auto"
            >
              {isClearingQueue ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              Limpiar cola de pendientes
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Receipt Auto-Print, Paper Width & Output Mode Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-5 w-5 text-primary" />
            Recibos de Venta y Facturas POS ({paperWidth})
          </CardTitle>
          <CardDescription>
            Elige el tamaño del rollo de tu impresora térmica (58mm o 80mm) y cómo deseas imprimir los recibos al cobrar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-xl border p-3.5 bg-muted/20">
            <div className="space-y-0.5">
              <Label htmlFor="auto-print-receipt" className="text-sm font-semibold cursor-pointer">
                Imprimir recibo automáticamente al cobrar
              </Label>
              <p className="text-xs text-muted-foreground">
                {autoPrintReceipt
                  ? "Encendido: en cada cobro el recibo saldrá marcado para imprimir automáticamente (puedes apagarlo en una venta puntual)."
                  : "Apagado: al cobrar NO abre ventana ni gasta papel. Puedes activar el switch en una venta puntual o reimprimir desde Ventas."}
              </p>
            </div>
            <Switch
              id="auto-print-receipt"
              checked={autoPrintReceipt}
              disabled={savingAutoPrint}
              onCheckedChange={handleAutoPrintToggle}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="paper-width-select" className="text-xs font-medium text-muted-foreground">
                Ancho de papel / Tipo de impresora
              </Label>
              <Select
                value={paperWidth}
                disabled={savingPaperWidth}
                onValueChange={(v) => handlePaperWidthChange(v as PrinterPaperWidth)}
              >
                <SelectTrigger id="paper-width-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="80mm">
                    80 mm — Térmica estándar (48 columnas)
                  </SelectItem>
                  <SelectItem value="58mm">
                    58 mm — Compacta USB / Bluetooth (32 columnas)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="receipt-output-mode" className="text-xs font-medium text-muted-foreground">
                Salida de recibos en este equipo
              </Label>
              <Select
                value={receiptOutputMode}
                onValueChange={(v) => handleReceiptOutputChange(v as ReceiptOutputMode)}
              >
                <SelectTrigger id="receipt-output-mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">
                    Automática — Térmica proxy si existe, si no navegador {paperWidth}
                  </SelectItem>
                  <SelectItem value="thermal_queue">
                    Solo Impresora Térmica (Cola print_jobs / PrintListener)
                  </SelectItem>
                  <SelectItem value="browser">
                    Solo Navegador {paperWidth} (Impresora USB / guardar PDF)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-dashed p-3 bg-background">
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              <strong>Dos formas de usar tu impresora USB en Windows:</strong>{" "}
              (1) <strong>Recomendada:</strong> regístrala abajo como <strong>USB Windows (Proxy)</strong>{" "}
              con <code>print-proxy</code> activo (imprime directo desde PC y celulares sin depender de impresora predeterminada).{" "}
              (2) <strong>Sin proxy:</strong> usa <strong>USB PC (Navegador)</strong> con Chrome{" "}
              <code>--kiosk-printing</code>.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleTestBrowserReceipt(paperWidth)}
              className="gap-1.5 whitespace-nowrap self-start sm:self-center"
            >
              <FileText className="h-3.5 w-3.5" />
              Probar tirilla {paperWidth}
            </Button>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : printers.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Printer className="mx-auto h-10 w-10 text-muted-foreground/50 mb-3" />
            <p className="text-muted-foreground">No hay impresoras registradas todavía.</p>
            <p className="text-xs text-muted-foreground mt-1">
              Pulsa <strong>Nueva Impresora</strong> para registrar tu impresora térmica (USB Windows con Proxy,
              USB Navegador, Red LAN o Bluetooth) y asignarla a categorías de cocina/barra.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {printers.map((printer) => {
            const edit = getEdit(printer);
            const status = testStatus[printer.id] || "idle";
            const isDirty = edits[printer.id] !== undefined;

            return (
              <Card key={printer.id}>
                <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                  <div className="space-y-1">
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                      <Printer className="h-4 w-4" />
                      <span>{printer.name}</span>
                      <Badge variant="secondary" className="text-[11px] font-medium">
                        {edit.paper_width}
                      </Badge>
                      <Badge variant="outline" className="text-[11px] gap-1 font-normal">
                        {connectionBadgeIcon(edit.connection_type)}
                        {CONNECTION_LABELS[edit.connection_type]}
                      </Badge>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Las categorías asignadas a esta impresora se envían automáticamente al confirmar pedidos.
                    </CardDescription>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => handleDelete(printer.id, printer.name)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground">Tipo de conexión</label>
                      <Select
                        value={edit.connection_type}
                        onValueChange={(v) =>
                          setEdit(printer, "connection_type", v as PrinterConnectionType)
                        }
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="usb_windows">USB Windows — Print Proxy (Recomendado PC)</SelectItem>
                          <SelectItem value="network">Red LAN / IP (print-proxy)</SelectItem>
                          <SelectItem value="usb_browser">USB PC (Navegador / --kiosk-printing)</SelectItem>
                          <SelectItem value="bluetooth_rawbt">Bluetooth / USB (Android RawBT)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground">Ancho de papel</label>
                      <Select
                        value={edit.paper_width}
                        onValueChange={(v) => {
                          const w = v as PrinterPaperWidth;
                          setEdit(printer, "paper_width", w);
                          if (w === "58mm") setEdit(printer, "auto_cut", false);
                        }}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="80mm">80 mm (48 columnas)</SelectItem>
                          <SelectItem value="58mm">58 mm (32 columnas)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {edit.connection_type === "usb_windows" &&
                    renderWindowsPrinterPicker(edit.device_name, (val) =>
                      setEdit(printer, "device_name", val)
                    )}

                  {edit.connection_type === "network" && (
                    <div className="flex items-end gap-3">
                      <div className="flex-1 space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">Dirección IP</label>
                        <Input
                          placeholder="192.168.1.200"
                          value={edit.ip}
                          onChange={(e) => setEdit(printer, "ip", e.target.value)}
                          className="h-9"
                        />
                      </div>
                      <div className="w-24 space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">Puerto</label>
                        <Input
                          placeholder="9100"
                          value={edit.port}
                          onChange={(e) => setEdit(printer, "port", e.target.value)}
                          className="h-9"
                        />
                      </div>
                    </div>
                  )}

                  {edit.connection_type !== "usb_browser" && (
                    <div className="flex items-center justify-between rounded-md border px-3 py-2 bg-muted/20">
                      <Label htmlFor={`autocut-${printer.id}`} className="text-xs font-medium cursor-pointer">
                        Cortador automático (cuchilla ESC/POS)
                      </Label>
                      <Switch
                        id={`autocut-${printer.id}`}
                        checked={edit.auto_cut}
                        onCheckedChange={(checked) => setEdit(printer, "auto_cut", checked)}
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    {isDirty && (
                      <Button
                        size="sm"
                        onClick={() => handleSave(printer)}
                        disabled={updatePrinter.isPending}
                        className="gap-1.5"
                      >
                        <Save className="h-3.5 w-3.5" /> Guardar
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleTest(printer, edit)}
                      disabled={
                        status === "testing" ||
                        (edit.connection_type === "network" && !edit.ip.trim()) ||
                        (edit.connection_type === "usb_windows" && !edit.device_name.trim())
                      }
                      className="gap-1.5"
                    >
                      {statusIcon(status, edit.connection_type)}
                      {status === "testing"
                        ? "Probando..."
                        : edit.connection_type === "usb_browser"
                        ? `Probar tirilla ${edit.paper_width}`
                        : "Test Conexión"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Dialogo Creacion */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nueva Impresora</DialogTitle>
            <DialogDescription>
              Elige el tipo de conexión y el tamaño de papel (58mm o 80mm).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nombre de la Estación</Label>
              <Input
                placeholder="Ej: Caja Principal, Barra de Bebidas"
                value={newPrinter.name}
                onChange={(e) => setNewPrinter((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Conexión</Label>
                <Select
                  value={newPrinter.connection_type}
                  onValueChange={(v) =>
                    setNewPrinter((prev) => ({
                      ...prev,
                      connection_type: v as PrinterConnectionType,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="usb_windows">USB Windows (Proxy)</SelectItem>
                    <SelectItem value="network">Red LAN / IP</SelectItem>
                    <SelectItem value="usb_browser">USB PC (Navegador)</SelectItem>
                    <SelectItem value="bluetooth_rawbt">Bluetooth / RawBT</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Ancho de papel</Label>
                <Select
                  value={newPrinter.paper_width}
                  onValueChange={(v) => {
                    const width = v as PrinterPaperWidth;
                    setNewPrinter((prev) => ({
                      ...prev,
                      paper_width: width,
                      auto_cut: width === "80mm",
                    }));
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="80mm">80 mm (estándar)</SelectItem>
                    <SelectItem value="58mm">58 mm (compacta)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {newPrinter.connection_type === "usb_windows" && (
              <div className="space-y-2 rounded-md border p-3 bg-muted/20">
                {renderWindowsPrinterPicker(newPrinter.device_name, (val) =>
                  setNewPrinter((prev) => ({ ...prev, device_name: val }))
                )}
                <p className="text-[11px] text-muted-foreground">
                  Envía ESC/POS directo por USB/BT usando <strong>print-proxy v2.0</strong>: funciona
                  desde celulares, no requiere impresora predeterminada ni <code>--kiosk-printing</code>.
                </p>
              </div>
            )}

            {newPrinter.connection_type === "network" && (
              <div className="flex gap-3">
                <div className="space-y-2 flex-1">
                  <Label>Dirección IP local</Label>
                  <Input
                    placeholder="192.168.1.xxx"
                    value={newPrinter.ip_address}
                    onChange={(e) =>
                      setNewPrinter((prev) => ({ ...prev, ip_address: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2 w-24">
                  <Label>Puerto</Label>
                  <Input
                    placeholder="9100"
                    value={newPrinter.port}
                    onChange={(e) => setNewPrinter((prev) => ({ ...prev, port: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {newPrinter.connection_type === "usb_browser" && (
              <p className="text-xs text-muted-foreground rounded-md bg-muted/40 p-2.5">
                No requiere IP ni <code>print-proxy</code>. Imprime recibos y comandas mediante{" "}
                <code>iframe</code> oculto en <strong>{newPrinter.paper_width}</strong> (con{" "}
                <code>--kiosk-printing</code> en Chrome imprime directo a la predeterminada de Windows).
              </p>
            )}

            {newPrinter.connection_type === "bluetooth_rawbt" && (
              <p className="text-xs text-muted-foreground rounded-md bg-muted/40 p-2.5">
                No requiere dirección IP. Empareja tu impresora Bluetooth con la app{" "}
                <strong>RawBT</strong> en Android para imprimir directo.
              </p>
            )}

            {newPrinter.connection_type !== "usb_browser" && (
              <div className="flex items-center justify-between rounded-md border px-3 py-2">
                <Label htmlFor="new-printer-autocut" className="text-xs font-medium cursor-pointer">
                  Cortador automático (cuchilla ESC/POS)
                </Label>
                <Switch
                  id="new-printer-autocut"
                  checked={newPrinter.auto_cut}
                  onCheckedChange={(checked) =>
                    setNewPrinter((prev) => ({ ...prev, auto_cut: checked }))
                  }
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreate} disabled={isCreating}>
              {isCreating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Crear Impresora
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
