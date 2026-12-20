import { supabase } from "@/integrations/supabase/client";
import {
  printSaleSummary,
  printControlSummaryBrowser,
  printComandaBrowser,
  printReceiptOptionsBrowser,
  type ReceiptBusinessInfo,
  type PaymentSplitEntry,
} from "@/lib/printableSummary";
import type {
  Order,
  OrderItem,
  Printer,
  PrinterPaperWidth,
  PrinterConnectionType,
} from "@/types/database";
import { toast } from "sonner";
import { BRAND } from "@/config/brand";

interface PrintItem {
  product_id: string;
  product_name: string;
  quantity: number;
  notes: string | null;
  category_id: string | null;
  modifiers?: any[];
}

interface PrinterTarget {
  printer_id: string;
  printer_name: string;
  ip_address: string;
  port: number;
  device_name?: string | null;
  paper_width?: PrinterPaperWidth;
  connection_type?: PrinterConnectionType;
  auto_cut?: boolean;
  items: PrintItem[];
}

export interface PrintComandaOptions {
  kind?: "comanda";
  items: PrintItem[];
  orderLabel: string;
  clientName?: string;
  waiterName?: string;
  orderType?: "mesa" | "domicilio" | "recoger";
  deliveryAddress?: string | null;
  deliveryPhone?: string | null;
  generalNotes?: string | null;
  totalAmount?: number;
}

export interface ReceiptPrintJobPayload {
  kind: "receipt";
  receipt: PrintReceiptOptions;
}

export type PrintJobPayload = PrintComandaOptions | ReceiptPrintJobPayload;

export type ReceiptOutputMode = "auto" | "thermal_queue" | "browser";

export function isReceiptPrintJob(payload: unknown): payload is ReceiptPrintJobPayload {
  return (
    Boolean(payload) &&
    typeof payload === "object" &&
    (payload as { kind?: string }).kind === "receipt" &&
    Boolean((payload as { receipt?: unknown }).receipt)
  );
}

export function getReceiptOutputModeKey(tenantId?: string | null): string {
  return tenantId ? `muvendi_receipt_output_${tenantId}` : "muvendi_receipt_output_default";
}

export function getReceiptOutputMode(tenantId?: string | null): ReceiptOutputMode {
  if (typeof window === "undefined") return "auto";
  const raw = window.localStorage.getItem(getReceiptOutputModeKey(tenantId));
  if (raw === "thermal_queue" || raw === "browser" || raw === "auto") return raw;
  return "auto";
}

export function setReceiptOutputMode(
  tenantId: string | null | undefined,
  mode: ReceiptOutputMode
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(getReceiptOutputModeKey(tenantId), mode);
  window.dispatchEvent(new CustomEvent("muvendi_receipt_output_changed", { detail: mode }));
}

export function isLocalPrintListenerEnabled(tenantId?: string | null): boolean {
  if (typeof window === "undefined") return false;
  const scopedKey = tenantId ? `mursat_print_mode_${tenantId}` : "tueta_print_mode";
  return (
    window.localStorage.getItem(scopedKey) === "enabled" ||
    (!tenantId && window.localStorage.getItem("tueta_print_mode") === "enabled")
  );
}

export function normalizePaperWidth(raw?: unknown): PrinterPaperWidth {
  return raw === "58mm" ? "58mm" : "80mm";
}

export function normalizeConnectionType(raw?: unknown): PrinterConnectionType {
  if (
    raw === "usb_windows" ||
    raw === "usb_browser" ||
    raw === "bluetooth_rawbt" ||
    raw === "network"
  ) {
    return raw;
  }
  return "network";
}

export function getPaperWidthKey(tenantId?: string | null): string {
  return tenantId ? `muvendi_paper_width_${tenantId}` : "muvendi_paper_width_default";
}

export function getReceiptPaperWidth(
  tenantId?: string | null,
  tenantSettings?: Record<string, unknown> | null
): PrinterPaperWidth {
  if (typeof window !== "undefined") {
    const raw = window.localStorage.getItem(getPaperWidthKey(tenantId));
    if (raw === "58mm" || raw === "80mm") return raw;
  }
  if (tenantSettings && tenantSettings.paper_width === "58mm") return "58mm";
  if (tenantSettings && tenantSettings.paper_width === "80mm") return "80mm";
  return "80mm";
}

export function setReceiptPaperWidth(
  tenantId: string | null | undefined,
  width: PrinterPaperWidth
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(getPaperWidthKey(tenantId), width);
  window.dispatchEvent(new CustomEvent("muvendi_paper_width_changed", { detail: width }));
}

export function getEscPosColumns(paperWidth: PrinterPaperWidth): number {
  return paperWidth === "58mm" ? 32 : 48;
}

export function stripAccentsForEscPos(text: string): string {
  return String(text ?? "")
    .replace(/á/g, "a")
    .replace(/é/g, "e")
    .replace(/í/g, "i")
    .replace(/ó/g, "o")
    .replace(/ú/g, "u")
    .replace(/Á/g, "A")
    .replace(/É/g, "E")
    .replace(/Í/g, "I")
    .replace(/Ó/g, "O")
    .replace(/Ú/g, "U")
    .replace(/ñ/g, "n")
    .replace(/Ñ/g, "N")
    .replace(/·/g, "-");
}

export function wrapEscPosLine(text: string, maxCols: number): string[] {
  const safeMax = Math.max(8, maxCols);
  const clean = stripAccentsForEscPos(text).trim();
  if (!clean) return [];

  const result: string[] = [];
  let remaining = clean;

  while (remaining.length > safeMax) {
    let breakIdx = remaining.lastIndexOf(" ", safeMax);
    if (breakIdx <= 0) {
      breakIdx = safeMax;
    }
    const line = remaining.slice(0, breakIdx).trimEnd();
    if (line.length > 0) result.push(line);
    remaining = remaining.slice(breakIdx).trimStart();
  }

  if (remaining.length > 0) {
    result.push(remaining);
  }
  return result;
}

export function formatEscPosLeftRight(
  left: string,
  right: string,
  maxCols: number
): string[] {
  const safeMax = Math.max(8, maxCols);
  const cleanLeft = stripAccentsForEscPos(left).trim();
  const cleanRight = stripAccentsForEscPos(right).trim();

  if (!cleanRight) return wrapEscPosLine(cleanLeft, safeMax);

  if (cleanLeft.length + 1 + cleanRight.length <= safeMax) {
    const spaces = safeMax - cleanLeft.length - cleanRight.length;
    return [`${cleanLeft}${" ".repeat(spaces)}${cleanRight}`];
  }

  const wrappedLeft = wrapEscPosLine(cleanLeft, safeMax);
  if (wrappedLeft.length === 0) {
    const pad = Math.max(0, safeMax - cleanRight.length);
    return [`${" ".repeat(pad)}${cleanRight.slice(0, safeMax)}`];
  }

  const lastIdx = wrappedLeft.length - 1;
  const lastLine = wrappedLeft[lastIdx];
  if (lastLine.length + 1 + cleanRight.length <= safeMax) {
    const spaces = safeMax - lastLine.length - cleanRight.length;
    wrappedLeft[lastIdx] = `${lastLine}${" ".repeat(spaces)}${cleanRight}`;
    return wrappedLeft;
  }

  const trimmedRight = cleanRight.slice(0, safeMax);
  const rightPad = Math.max(0, safeMax - trimmedRight.length);
  wrappedLeft.push(`${" ".repeat(rightPad)}${trimmedRight}`);
  return wrappedLeft;
}

function isMissingPrinterProfileColumnError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; message?: string; details?: string };
  const code = e.code || "";
  const msg = `${e.message || ""} ${e.details || ""}`.toLowerCase();
  return (
    code === "42703" ||
    code === "PGRST204" ||
    msg.includes("paper_width") ||
    msg.includes("connection_type") ||
    msg.includes("device_name") ||
    msg.includes("auto_cut")
  );
}

export async function fetchTenantPrintersSafe(
  tenantId?: string | null,
  activeOnly = true
): Promise<Printer[]> {
  const mapPrinter = (row: Record<string, unknown>): Printer => ({
    id: String(row.id),
    tenant_id: row.tenant_id ? String(row.tenant_id) : undefined,
    name: String(row.name || ""),
    ip_address: row.ip_address ? String(row.ip_address) : null,
    port: row.port !== null && row.port !== undefined ? Number(row.port) : 9100,
    paper_width: normalizePaperWidth(row.paper_width),
    connection_type: normalizeConnectionType(row.connection_type),
    device_name: row.device_name ? String(row.device_name) : null,
    auto_cut:
      typeof row.auto_cut === "boolean"
        ? row.auto_cut
        : normalizePaperWidth(row.paper_width) !== "58mm",
    is_active: typeof row.is_active === "boolean" ? row.is_active : true,
  });

  let extQuery = supabase
    .from("printers")
    .select(
      "id, tenant_id, name, ip_address, port, paper_width, connection_type, device_name, auto_cut, is_active"
    );
  if (activeOnly) extQuery = extQuery.eq("is_active", true);
  if (tenantId) extQuery = extQuery.eq("tenant_id", tenantId);

  const { data: extData, error: extErr } = await extQuery;
  if (!extErr && extData) {
    return (extData as Record<string, unknown>[]).map(mapPrinter);
  }

  if (extErr && !isMissingPrinterProfileColumnError(extErr)) {
    console.error("❌ Error consultando printers:", extErr);
    return [];
  }

  // Fallback para entornos donde aún no se ha ejecutado 14_printer_profiles_58mm_80mm.sql
  let legacyQuery = supabase
    .from("printers")
    .select("id, name, ip_address, port");
  if (activeOnly) legacyQuery = legacyQuery.eq("is_active", true);
  if (tenantId) legacyQuery = legacyQuery.eq("tenant_id", tenantId);

  const { data: legacyData, error: legacyErr } = await legacyQuery;
  if (legacyErr || !legacyData) {
    console.error("❌ Error consultando printers (fallback):", legacyErr);
    return [];
  }

  return (legacyData as Record<string, unknown>[]).map(mapPrinter);
}

export interface WindowsPrinterInfo {
  name: string;
  portName: string;
  isDefault: boolean;
  workOffline: boolean;
}

/**
 * Consulta las impresoras instaladas en este PC Windows a través del print-proxy local.
 */
export async function fetchLocalWindowsPrinters(): Promise<{
  ok: boolean;
  printers: WindowsPrinterInfo[];
  error?: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch("http://localhost:8081/printers", {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        printers: [],
        error: `El proxy respondió con estado ${res.status}. Asegúrate de ejecutar la versión v2.0 de print-proxy.`,
      };
    }
    const data = await res.json();
    const printers: WindowsPrinterInfo[] = Array.isArray(data?.printers)
      ? data.printers.map((p: Record<string, unknown>) => ({
          name: String(p.name || ""),
          portName: String(p.portName || ""),
          isDefault: Boolean(p.isDefault),
          workOffline: Boolean(p.workOffline),
        }))
      : [];
    return { ok: true, printers };
  } catch (err: any) {
    return {
      ok: false,
      printers: [],
      error:
        err?.name === "AbortError"
          ? "El proxy local tardó demasiado en responder."
          : "No se detectó print-proxy activo en http://localhost:8081. Ejecuta start.bat o iniciar-impresora-oculto.vbs.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Envía bytes ESC/POS crudos (RAW) a una impresora instalada en Windows (USB o Bluetooth)
 * usando el spooler nativo a través de print-proxy v2.0.
 */
export async function sendViaWindowsProxy(
  payload: Uint8Array,
  printerName: string
): Promise<void> {
  const cleanName = printerName.trim();
  if (!cleanName) {
    throw new Error("Falta el nombre de la impresora en Windows.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch("http://localhost:8081/print", {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Printer-Type": "windows",
        "X-Printer-Name": encodeURIComponent(cleanName),
        "X-Printer-Name-Encoded": "1",
      },
      body: new Blob([payload as any]),
      signal: controller.signal,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      throw new Error(`Error en print-proxy (Windows): ${detail || res.statusText}`);
    }
  } catch (err: any) {
    if (err?.name === "AbortError") {
      console.error("❌ El proxy local (USB Windows) no respondió a tiempo.");
      toast.error("Error de impresión USB", {
        description: "El proxy local tardó mucho en responder. Verifica que print-proxy esté abierto.",
      });
    } else {
      console.error(`❌ Error enviando ticket USB Windows a "${cleanName}":`, err);
      toast.error("Error de impresión USB Windows", {
        description:
          err?.message?.includes("print-proxy (Windows)")
            ? err.message
            : `Verifica que 'start.bat' de ${BRAND.productName} Print Proxy (v2.0) esté abierto.`,
      });
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Detect if running on Android mobile (likely has RawBT)
 */
function isMobileAndroid(): boolean {
  return /Android/i.test(navigator.userAgent);
}

/**
 * Build the ESC/POS binary payload for a single printer target
 */
export function buildTicketPayload(
  target: PrinterTarget,
  opts: Omit<PrintComandaOptions, "items">
): Uint8Array {
  const encoder = new TextEncoder();
  const ESC = 0x1B;
  const GS = 0x1D;
  const parts: Uint8Array[] = [];

  const paperWidth = normalizePaperWidth(target.paper_width);
  const is58 = paperWidth === "58mm";
  const cols = getEscPosColumns(paperWidth);
  const autoCut = target.auto_cut ?? !is58;
  const sep = "=".repeat(cols);

  const encodeLines = (lines: string[]) => {
    for (const line of lines) {
      parts.push(encoder.encode(`${line}\n`));
    }
  };

  // En 58mm, doble ancho (0x11) deja solo 16 caracteres por línea; usamos doble alto (0x01)
  // para mantener las 32 columnas legibles sin partir nombres ni montos.
  const emphasisSizeByte = is58 ? 0x01 : 0x11;

  // ESC @ — Initialize printer
  parts.push(new Uint8Array([ESC, 0x40]));

  // === HEADER: Order label ===
  parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
  parts.push(new Uint8Array([GS, 0x21, emphasisSizeByte]));
  encodeLines(wrapEscPosLine(opts.orderLabel, cols));
  parts.push(new Uint8Array([GS, 0x21, 0x00]));  // Normal size
  parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF

  // === Client name ===
  const displayClient = opts.clientName || "Cliente Ocasional";
  encodeLines(wrapEscPosLine(`Cliente: ${displayClient}`, cols));

  // === Delivery details (only for domicilio) ===
  if (opts.orderType === "domicilio") {
    if (opts.deliveryAddress) {
      encodeLines(wrapEscPosLine(`Dir: ${opts.deliveryAddress}`, cols));
    }
    if (opts.deliveryPhone) {
      encodeLines(wrapEscPosLine(`Tel: ${opts.deliveryPhone}`, cols));
    }
  }

  // === Waiter / Attendant ===
  if (opts.waiterName) {
    encodeLines(wrapEscPosLine(`Atendido por: ${opts.waiterName}`, cols));
  }

  // === Printer destination ===
  encodeLines(wrapEscPosLine(`>> ${target.printer_name.toUpperCase()} <<`, cols));

  // === Date/time ===
  encodeLines(wrapEscPosLine(new Date().toLocaleString("es-CO"), cols));

  // Separator
  parts.push(encoder.encode(`${sep}\n`));

  // === Items with notes and modifiers ===
  for (const item of target.items) {
    parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
    parts.push(new Uint8Array([GS, 0x21, emphasisSizeByte]));
    const itemCols = is58 ? cols : Math.floor(cols / 2);
    encodeLines(wrapEscPosLine(`${item.quantity}x ${item.product_name}`, itemCols));
    parts.push(new Uint8Array([GS, 0x21, 0x00]));  // Normal size
    parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF

    // Print modifiers, if any
    if (item.modifiers && item.modifiers.length > 0) {
      parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
      if (!is58) {
        parts.push(new Uint8Array([ESC, 0x4D, 0x01])); // Font B (smaller base font)
        parts.push(new Uint8Array([GS, 0x21, 0x11]));
      }
      for (const mod of item.modifiers) {
        encodeLines(wrapEscPosLine(`  + ${String(mod.option_name || "").toUpperCase()}`, cols));
      }
      if (!is58) {
        parts.push(new Uint8Array([GS, 0x21, 0x00]));
        parts.push(new Uint8Array([ESC, 0x4D, 0x00]));
      }
      parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF
    }

    if (item.notes) {
      parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
      if (!is58) {
        parts.push(new Uint8Array([ESC, 0x4D, 0x01]));
        parts.push(new Uint8Array([GS, 0x21, 0x11]));
      }
      encodeLines(wrapEscPosLine(`  >>> ${item.notes.toUpperCase()}`, cols));
      if (!is58) {
        parts.push(new Uint8Array([GS, 0x21, 0x00]));
        parts.push(new Uint8Array([ESC, 0x4D, 0x00]));
      }
      parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF
    }
  }

  // Separator
  parts.push(encoder.encode(`${sep}\n`));

  // === General notes ===
  if (opts.generalNotes) {
    parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
    parts.push(encoder.encode("NOTAS DEL PEDIDO:\n"));
    parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF
    encodeLines(wrapEscPosLine(opts.generalNotes, cols));
    parts.push(encoder.encode(`${sep}\n`));
  }

  // === TOTAL (solo para Domicilios y Mostrador) ===
  if ((opts.orderType === "domicilio" || opts.orderType === "recoger") && opts.totalAmount !== undefined) {
    parts.push(new Uint8Array([ESC, 0x61, 0x02])); // R / Right align
    parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
    parts.push(new Uint8Array([GS, 0x21, emphasisSizeByte]));
    encodeLines(
      wrapEscPosLine(
        `${is58 ? "TOTAL" : "TOTAL COBRAR"}: $${opts.totalAmount.toLocaleString("es-CO")}`,
        cols
      )
    );
    parts.push(new Uint8Array([GS, 0x21, 0x00]));  // Normal size
    parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF
    parts.push(new Uint8Array([ESC, 0x61, 0x00])); // L / Left align
  }

  // Extra line feeds so text doesn't get cut / easier manual tear on 58mm
  parts.push(encoder.encode(is58 ? "\n\n\n\n" : "\n\n\n\n\n"));

  // GS V 0 — Full cut (solo si la impresora tiene cuchilla automática)
  if (autoCut) {
    parts.push(new Uint8Array([GS, 0x56, 0x00]));
  }

  // Merge all parts into one Uint8Array
  const totalLen = parts.reduce((s, p) => s + p.length, 0);
  const payload = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of parts) {
    payload.set(part, offset);
    offset += part.length;
  }

  return payload;
}

/**
 * Construye un ticket de prueba ESC/POS adaptado a 58mm (32 cols) u 80mm (48 cols).
 */
export function buildTestEscPosPayload(
  name: string,
  paperWidth: PrinterPaperWidth = "80mm",
  autoCut?: boolean
): Uint8Array {
  const encoder = new TextEncoder();
  const ESC = 0x1B;
  const GS = 0x1D;
  const width = normalizePaperWidth(paperWidth);
  const is58 = width === "58mm";
  const cols = getEscPosColumns(width);
  const shouldCut = autoCut ?? !is58;
  const sep = "=".repeat(cols);
  const ruler = "1234567890".repeat(Math.ceil(cols / 10)).slice(0, cols);
  const parts: Uint8Array[] = [];

  parts.push(new Uint8Array([ESC, 0x40])); // Init
  parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
  parts.push(new Uint8Array([GS, 0x21, is58 ? 0x01 : 0x11]));
  parts.push(encoder.encode(`TEST OK (${width})\n`));
  parts.push(new Uint8Array([GS, 0x21, 0x00]));
  parts.push(new Uint8Array([ESC, 0x45, 0x00]));

  for (const line of wrapEscPosLine(name, cols)) {
    parts.push(encoder.encode(`${line}\n`));
  }
  parts.push(encoder.encode(`${sep}\n`));
  parts.push(encoder.encode(`${ruler}\n`));
  parts.push(encoder.encode(`${stripAccentsForEscPos(new Date().toLocaleString("es-CO"))}\n`));
  parts.push(encoder.encode(`${sep}\n`));
  parts.push(encoder.encode(is58 ? "\n\n\n\n" : "\n\n\n\n\n"));
  if (shouldCut) {
    parts.push(new Uint8Array([GS, 0x56, 0x00]));
  }

  const totalLen = parts.reduce((s, p) => s + p.length, 0);
  const payload = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of parts) {
    payload.set(part, offset);
    offset += part.length;
  }
  return payload;
}

/**
 * Send payload via RawBT (Android) — opens rawbt: URI with base64 data
 */
function sendViaRawBT(payload: Uint8Array): void {
  // Convert Uint8Array to base64
  let binary = "";
  for (let i = 0; i < payload.length; i++) {
    binary += String.fromCharCode(payload[i]);
  }
  const base64 = btoa(binary);
  const url = `rawbt:base64,${base64}`;
  window.location.href = url;
}

/**
 * Send payload via local node proxy (desktop / fallback)
 * This avoids the browser appending raw HTTP headers to the print stream.
 */
async function sendViaHTTP(payload: Uint8Array, ip: string, port: number): Promise<void> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`http://localhost:8081/print`, {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Printer-IP": ip,
        "X-Printer-Port": port.toString(),
      },
      body: new Blob([payload as any]),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Error en proxy local: ${res.statusText}`);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (err: any) {
    if (err.name === 'AbortError') {
      console.error("❌ El proxy local no respondió a tiempo.");
      toast.error("Error de impresión", {
        description: "El proxy local (print-proxy) tardó mucho en responder. Verifica que esté abierto.",
      });
    } else {
      console.error("❌ Error enviando ticket al proxy:", err);
      toast.error("Error de conexión con la caja", {
        description: `Asegúrate de tener la consola local 'start.bat' de ${BRAND.productName} Print Proxy abierta.`,
      });
    }
    throw err; // Re-throw to handle it in printing loop
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Drops a formatted print job into the Supabase 'print_jobs' queue.
 * This is safe to call from any mobile phone or external device.
 */
export async function printComanda(
  opts: PrintComandaOptions,
  tenantId?: string | null
): Promise<boolean> {
  try {
    // Send to Supabase to be picked up by the desktop listener
    const { error } = await supabase.from("print_jobs").insert({
      ...(tenantId ? { tenant_id: tenantId } : {}),
      payload: opts as any,
      status: "pending",
    });
    if (error) throw error;
    console.log("✅ Trabajo de impresión enviado a la nube");
    return true;
  } catch (err) {
    console.error("❌ Error enviando trabajo de impresión:", err);
    toast.error("Error de impresión", {
      description: "No se pudo enviar el ticket a la cola en la nube.",
    });
    return false;
  }
}

/**
 * Encola un recibo de venta 80mm en `print_jobs` para que la estación con Modo Impresión
 * (`PrintListener`, el mismo motor de las heladerías) lo imprima automáticamente en la térmica.
 */
export async function enqueueReceiptPrint(
  receipt: PrintReceiptOptions,
  tenantId?: string | null
): Promise<boolean> {
  try {
    const jobPayload: ReceiptPrintJobPayload = {
      kind: "receipt",
      receipt,
    };
    const { error } = await supabase.from("print_jobs").insert({
      ...(tenantId ? { tenant_id: tenantId } : {}),
      payload: jobPayload as any,
      status: "pending",
    });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error("❌ Error enviando recibo a la cola de impresión:", err);
    return false;
  }
}

/**
 * Resolves printer routing and sends RAW thermal data across the local IP network.
 * Only the designated PC/Cashier station running the listener should call this.
 * Soporta tanto comandas de cocina/barra como recibos de venta (`kind: "receipt"`).
 */
export async function executePrintJob(
  opts: PrintJobPayload,
  tenantId?: string | null
): Promise<void> {
  if (isReceiptPrintJob(opts)) {
    await executeReceiptPrintJob(opts.receipt, tenantId);
    return;
  }

  const { items } = opts;

  if (items.length === 0) {
    console.warn("⚠️ printComanda: No hay items para imprimir");
    return;
  }

  // 1. Always re-fetch category_id by product_id at runtime.
  //    This is more reliable than trusting whatever was stored in the print_jobs payload,
  //    which can have null category_ids if the products query was slow/incomplete at order time.
  const productIds = [...new Set(items.map((i) => i.product_id).filter(Boolean))];

  let prodCategoryMap = new Map<string, string>();
  if (productIds.length > 0) {
    const { data: productRows, error: prodErr } = await supabase
      .from("products")
      .select("id, category_id")
      .in("id", productIds);

    if (prodErr) {
      console.error("❌ Error consultando products:", prodErr);
    } else if (productRows) {
      prodCategoryMap = new Map<string, string>(
        productRows
          .filter((p) => p.category_id)
          .map((p) => [p.id, p.category_id as string])
      );
    }
  }

  // Enrich items with the freshly resolved category_id
  const enrichedItems = items.map((item) => ({
    ...item,
    category_id: prodCategoryMap.get(item.product_id) ?? item.category_id,
  }));

  // Fetch all available printers first (con soporte retrocompatible 58mm/80mm)
  const allPrinters = await fetchTenantPrintersSafe(tenantId, false);

  if (!allPrinters || allPrinters.length === 0) {
    console.warn("⚠️ printComanda: No hay impresoras registradas en la base de datos.");
    toast.error("Sin impresoras configuradas", { description: "Registra al menos una impresora en Ajustes → Impresoras." });
    return;
  }

  // 2. Get category -> printer mappings
  const categoryIds = [...new Set(enrichedItems.map((i) => i.category_id).filter(Boolean))] as string[];
  const catToPrinters = new Map<string, string[]>();

  if (categoryIds.length > 0) {
    const { data: mappings, error: mapErr } = await supabase
      .from("category_printers")
      .select("category_id, printer_id")
      .in("category_id", categoryIds);

    if (mapErr) {
      console.error("❌ Error consultando category_printers:", mapErr);
    } else if (mappings) {
      for (const m of mappings) {
        const arr = catToPrinters.get(m.category_id) || [];
        arr.push(m.printer_id);
        catToPrinters.set(m.category_id, arr);
      }
    }
  }

  // Build printer groups (conviven network, usb_windows, usb_browser y bluetooth_rawbt)
  const printerMap = new Map<string, PrinterTarget>();
  for (const p of allPrinters) {
    const connType = normalizeConnectionType(p.connection_type);
    const width = normalizePaperWidth(p.paper_width);
    const winName = (p.device_name || "").trim() || (connType === "usb_windows" ? (p.ip_address || "").trim() : "");
    if (connType === "network" && !p.ip_address) continue;
    if (connType === "usb_windows" && !winName) continue;
    printerMap.set(p.id, {
      printer_id: p.id,
      printer_name: p.name,
      ip_address: p.ip_address || "",
      port: p.port || 9100,
      device_name: winName || null,
      paper_width: width,
      connection_type: connType,
      auto_cut: p.auto_cut ?? width !== "58mm",
      items: [],
    });
  }

  // 3. Assign items to printers ONLY if their category has an assigned printer
  for (const item of enrichedItems) {
    if (!item.category_id) {
      // Unassigned category (e.g. productos sin categoría) -> Do not print in kitchen/barra
      continue;
    }
    const pIds = catToPrinters.get(item.category_id) || [];
    // If the category has no printers assigned (e.g. Bebidas/Gaseosas sin impresora), pIds is empty
    for (const pid of pIds) {
      const target = printerMap.get(pid);
      if (target) {
        target.items.push(item);
      }
    }
  }

  // 4. Send to each printer that has items assigned
  const targets = [...printerMap.values()].filter((t) => t.items.length > 0);

  if (targets.length === 0) {
    console.log("ℹ️ printComanda: Ningún item de la orden requiere impresión en cocina/barra (ej. productos sin impresora).");
    return;
  }

  console.log(
    `🖨️ [executePrintJob] Enviando comanda a ${targets.length} impresora(s):`,
    targets.map((t) => `${t.printer_name} [${t.connection_type}] (${t.items.length} items)`)
  );

  const useRawBT = isMobileAndroid();

  if (useRawBT) {
    // RawBT: send sequentially (each opens the app)
    for (const target of targets) {
      try {
        if (target.connection_type === "usb_browser") continue;
        const payload = buildTicketPayload(target, opts);
        sendViaRawBT(payload);
        console.log(`✅ Comanda enviada via RawBT a ${target.printer_name}`);
        await new Promise((r) => setTimeout(r, 500));
      } catch (err) {
        console.error(`❌ Error enviando via RawBT a ${target.printer_name}:`, err);
      }
    }
  } else {
    const promises = targets.map(async (target) => {
      try {
        if (target.connection_type === "usb_browser") {
          printComandaBrowser({
            orderLabel: opts.orderLabel,
            printerName: target.printer_name,
            items: target.items,
            clientName: opts.clientName,
            waiterName: opts.waiterName,
            orderType: opts.orderType,
            deliveryAddress: opts.deliveryAddress,
            deliveryPhone: opts.deliveryPhone,
            generalNotes: opts.generalNotes,
            totalAmount: opts.totalAmount,
            paperWidth: target.paper_width ?? "80mm",
          });
          console.log(`✅ Comanda encolada en navegador (${target.paper_width}) para ${target.printer_name}`);
          return;
        }

        if (target.connection_type === "bluetooth_rawbt") {
          return;
        }

        const payload = buildTicketPayload(target, opts);
        if (target.connection_type === "usb_windows" && target.device_name) {
          await sendViaWindowsProxy(payload, target.device_name);
          console.log(`✅ Comanda enviada vía print-proxy USB a ${target.printer_name} (${target.device_name})`);
        } else {
          await sendViaHTTP(payload, target.ip_address, target.port);
          console.log(`✅ Comanda enviada a ${target.printer_name} (${target.ip_address})`);
        }
      } catch (err) {
        console.error(`❌ Error enviando a ${target.printer_name}:`, err);
      }
    });
    await Promise.allSettled(promises);
  }
}

/**
 * Convenience helper to pull an existing order and its active items from the database
 * and send them to printComanda(). Useful for printing web orders upon acceptance.
 */
export async function reprintOrder(orderId: string): Promise<boolean> {
  try {
    const { data: order, error: orderErr } = await supabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (orderErr || !order) {
      console.error("❌ Elemento order no encontrado:", orderErr);
      return false;
    }

    const { data: itemsData, error: itemsErr } = await supabase
      .from("order_items")
      .select(`
        *,
        products (
          name,
          category_id
        )
      `)
      .eq("order_id", orderId)
      .neq("status", "cancelado");

    if (itemsErr || !itemsData || itemsData.length === 0) {
      console.warn("⚠️ Sin items para imprimir");
      return false;
    }

    let waiterName: string | undefined;
    if (order.waiter_id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", order.waiter_id)
        .maybeSingle();
      waiterName = profile?.full_name || undefined;
    }

    let orderLabel: string;
    if (order.type === "domicilio") {
      orderLabel = `DOMICILIO #${order.order_number}`;
    } else if (order.type === "recoger") {
      orderLabel = `MOSTRADOR #${order.order_number}`;
    } else {
      let tableName = "";
      if (order.table_id) {
        const { data: tbl } = await supabase
          .from("tables")
          .select("name")
          .eq("id", order.table_id)
          .maybeSingle();
        tableName = tbl?.name || "";
      }
      orderLabel = tableName
        ? `MESA ${tableName} #${order.order_number}`
        : `MESA #${order.order_number}`;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const printItems: PrintItem[] = itemsData.map((row: any) => ({
      product_id: row.product_id,
      product_name: row.products?.name || "Producto",
      quantity: row.quantity,
      notes: row.notes || null,
      category_id: row.products?.category_id || null,
      modifiers: row.modifiers || [],
    }));

    return await printComanda(
      {
        items: printItems,
        orderLabel,
        clientName: order.client_name || undefined,
        waiterName,
        orderType: order.type as "mesa" | "domicilio" | "recoger",
        deliveryAddress: order.delivery_address,
        deliveryPhone: order.delivery_phone,
        generalNotes: order.general_notes,
        totalAmount: order.total_amount,
      },
      order.tenant_id
    );
  } catch (err) {
    console.error("Error en reprintOrder:", err);
    return false;
  }
}

export interface PrintReceiptOptions {
  restaurantName: string;
  nit: string;
  address: string;
  phone: string;
  taxRegime: string;
  posResolution: string;
  slogan: string;
  footerMessage: string;
  tableName: string;
  orderNumber: number;
  waiterName: string;
  items: { name: string; quantity: number; unit_price: number }[];
  tipPercentage: number;
  paymentMethod?: string;
  cashReceived?: number;
  changeAmount?: number;
  discountAmount?: number;
  discountLabel?: string;
  paymentSplits?: PaymentSplitEntry[];
  clientName?: string;
  isPaidReceipt?: boolean;
  paperWidth?: PrinterPaperWidth;
  autoCut?: boolean;
}

export function buildReceiptPayload(opts: PrintReceiptOptions): Uint8Array {
  const encoder = new TextEncoder();

  const paperWidth = normalizePaperWidth(opts.paperWidth);
  const is58 = paperWidth === "58mm";
  const cols = getEscPosColumns(paperWidth);
  const autoCut = opts.autoCut ?? !is58;
  const sep = "-".repeat(cols);

  const encodeText = (text: string) => encoder.encode(stripAccentsForEscPos(text));
  const encodeWrapped = (text: string) => {
    for (const line of wrapEscPosLine(text, cols)) {
      parts.push(encodeText(`${line}\n`));
    }
  };
  const encodeLeftRight = (left: string, right: string) => {
    for (const line of formatEscPosLeftRight(left, right, cols)) {
      parts.push(encodeText(`${line}\n`));
    }
  };

  const ESC = 0x1B;
  const GS = 0x1D;
  const parts: Uint8Array[] = [];

  parts.push(new Uint8Array([ESC, 0x40])); // Init

  // Center alignment
  parts.push(new Uint8Array([ESC, 0x61, 0x01]));

  // Header (Normal size, just bold)
  parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold
  encodeWrapped(opts.restaurantName);
  parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold off

  if (opts.nit) encodeWrapped(`NIT: ${opts.nit}`);
  if (opts.taxRegime) encodeWrapped(opts.taxRegime);
  if (opts.address) encodeWrapped(`Dir: ${opts.address}`);
  if (opts.phone) encodeWrapped(`Tel: ${opts.phone}`);
  if (opts.posResolution) encodeWrapped(`Res: ${opts.posResolution}`);

  parts.push(encodeText("\n"));

  // Left alignment for details
  parts.push(new Uint8Array([ESC, 0x61, 0x00]));

  if (opts.isPaidReceipt) {
    encodeWrapped(`RECIBO DE VENTA #${opts.orderNumber}`);
    if (opts.clientName) encodeWrapped(`CLIENTE: ${opts.clientName}`);
  } else {
    encodeLeftRight(`MESA: ${opts.tableName}`, `ORDEN: #${opts.orderNumber}`);
  }
  encodeWrapped(`FECHA: ${new Date().toLocaleString("es-CO")}`);
  encodeWrapped(`ATENDIO: ${opts.waiterName}`);
  if (opts.paymentMethod) {
    encodeWrapped(`PAGO: ${opts.paymentMethod}`);
  }
  parts.push(encodeText(`${sep}\n`));

  encodeLeftRight("CANT DESCRIPCION", is58 ? "TOTAL" : "SUBTOTAL");
  parts.push(encodeText(`${sep}\n`));

  let subtotal = 0;
  for (const item of opts.items) {
    const itemSub = item.quantity * item.unit_price;
    subtotal += itemSub;
    const left = `${item.quantity}x ${item.name}`;
    const right = `$${itemSub.toLocaleString("es-CO")}`;
    encodeLeftRight(left, right);
  }

  parts.push(encodeText(`${sep}\n`));

  // Right alignment for totals
  parts.push(new Uint8Array([ESC, 0x61, 0x02]));
  encodeWrapped(`SUBTOTAL: $ ${subtotal.toLocaleString("es-CO")}`);

  const discount = Math.max(0, Math.min(subtotal, Number(opts.discountAmount || 0)));
  if (discount > 0) {
    const dLabel = opts.discountLabel ? ` (${opts.discountLabel})` : "";
    encodeWrapped(`DESCUENTO${dLabel}: -$ ${discount.toLocaleString("es-CO")}`);
  }

  const netSubtotal = Math.max(0, subtotal - discount);
  let tip = 0;
  if (opts.tipPercentage > 0) {
    tip = Math.round(netSubtotal * (opts.tipPercentage / 100));
    encodeWrapped(`PROPINA (${opts.tipPercentage}%): $ ${tip.toLocaleString("es-CO")}`);
  }

  const total = netSubtotal + tip;
  parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold
  parts.push(new Uint8Array([GS, 0x21, 0x01]));  // Double height (mantiene ancho completo)
  encodeWrapped(`TOTAL: $ ${total.toLocaleString("es-CO")}`);
  parts.push(new Uint8Array([GS, 0x21, 0x00]));
  parts.push(new Uint8Array([ESC, 0x45, 0x00]));

  if (opts.paymentSplits && opts.paymentSplits.length > 1) {
    for (const split of opts.paymentSplits) {
      encodeWrapped(`${split.method}: $ ${Math.round(split.amount).toLocaleString("es-CO")}`);
    }
  }

  if (opts.cashReceived !== undefined && opts.cashReceived > 0) {
    const chg = Math.max(0, opts.changeAmount ?? opts.cashReceived - total);
    encodeWrapped(`RECIBIDO: $ ${opts.cashReceived.toLocaleString("es-CO")}`);
    encodeWrapped(`CAMBIO: $ ${chg.toLocaleString("es-CO")}`);
  }

  parts.push(encodeText("\n"));

  // Center alignment for footer
  parts.push(new Uint8Array([ESC, 0x61, 0x01]));
  if (opts.slogan) encodeWrapped(opts.slogan);
  if (opts.footerMessage) {
    parts.push(encodeText("\n"));
    const msgLines = opts.footerMessage.replace(/\\n/g, "\n").split("\n");
    for (const line of msgLines) {
      if (line.trim()) {
        encodeWrapped(line);
      } else {
        parts.push(encodeText("\n"));
      }
    }
  }

  if (!opts.isPaidReceipt) {
    parts.push(encodeText("\n"));
    encodeWrapped("DOCUMENTO NO VALIDO COMO FACTURA");
  }

  parts.push(encoder.encode(is58 ? "\n\n\n\n" : "\n\n\n\n\n")); // Feed
  if (autoCut) {
    parts.push(new Uint8Array([GS, 0x56, 0x00])); // Cut
  }

  const totalLen = parts.reduce((s, p) => s + p.length, 0);
  const payload = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    payload.set(p, offset);
    offset += p.length;
  }
  return payload;
}

function isProxyPrinterReady(p: Printer): boolean {
  const conn = normalizeConnectionType(p.connection_type);
  if (conn === "network") return Boolean(p.ip_address && p.ip_address.trim());
  if (conn === "usb_windows") return Boolean((p.device_name || p.ip_address || "").trim());
  return false;
}

function getWindowsDeviceName(p: Printer): string {
  return (p.device_name || p.ip_address || "").trim();
}

export async function printControlReceipt(opts: PrintReceiptOptions): Promise<void> {
  const printers = await fetchTenantPrintersSafe(undefined, false);
  const fallbackWidth = opts.paperWidth ?? getReceiptPaperWidth();

  const preferredPrinter =
    printers.find((p) => p.name.toLowerCase().includes("caja")) || printers[0];

  const proxyPrinter =
    printers.find((p) => p.name.toLowerCase().includes("caja") && isProxyPrinterReady(p)) ||
    printers.find((p) => isProxyPrinterReady(p));

  if (
    preferredPrinter &&
    normalizeConnectionType(preferredPrinter.connection_type) === "usb_browser" &&
    !proxyPrinter
  ) {
    const ok = printControlSummaryBrowser({
      ...opts,
      paperWidth: normalizePaperWidth(preferredPrinter.paper_width ?? fallbackWidth),
    });
    if (!ok) {
      toast.warning("Permite ventanas emergentes para imprimir la pre-cuenta.");
    }
    return;
  }

  if (!proxyPrinter) {
    if (isMobileAndroid() && printers.length > 0) {
      const target = preferredPrinter!;
      const width = normalizePaperWidth(target.paper_width ?? fallbackWidth);
      const payload = buildReceiptPayload({
        ...opts,
        paperWidth: width,
        autoCut: target.auto_cut ?? width !== "58mm",
      });
      sendViaRawBT(payload);
      return;
    }

    const ok = printControlSummaryBrowser({
      ...opts,
      paperWidth: fallbackWidth,
    });
    if (!ok) {
      toast.warning("Permite ventanas emergentes para imprimir la pre-cuenta.");
    }
    return;
  }

  const width = normalizePaperWidth(proxyPrinter.paper_width ?? fallbackWidth);
  const connType = normalizeConnectionType(proxyPrinter.connection_type);
  const payload = buildReceiptPayload({
    ...opts,
    paperWidth: width,
    autoCut: proxyPrinter.auto_cut ?? width !== "58mm",
  });

  if (isMobileAndroid()) {
    try {
      sendViaRawBT(payload);
      console.log(`✅ Pre-cuenta enviada via RawBT (${width})`);
    } catch (err) {
      console.error(`❌ Error enviando via RawBT:`, err);
    }
  } else {
    try {
      if (connType === "usb_windows") {
        await sendViaWindowsProxy(payload, getWindowsDeviceName(proxyPrinter));
      } else {
        await sendViaHTTP(payload, proxyPrinter.ip_address!, proxyPrinter.port || 9100);
      }
      console.log(`✅ Pre-cuenta enviada a ${proxyPrinter.name} (${width})`);
      toast.success("Imprimiendo cuenta...");
    } catch (err) {
      console.error(`❌ Error enviando a ${proxyPrinter.name}:`, err);
    }
  }
}

/**
 * Ejecuta la impresión térmica de un recibo de venta desde la estación con impresora
 * (invocado directamente o por PrintListener al recibir un trabajo `kind: "receipt"`).
 * Soporta Red LAN/IP, USB Windows (print-proxy), USB Navegador (iframe) y Android RawBT.
 */
export async function executeReceiptPrintJob(
  receiptOpts: PrintReceiptOptions,
  tenantId?: string | null
): Promise<boolean> {
  const printers = await fetchTenantPrintersSafe(tenantId, true);
  if (printers.length === 0) {
    return false;
  }

  const proxyPrinter =
    printers.find((p) => p.name.toLowerCase().includes("caja") && isProxyPrinterReady(p)) ||
    printers.find((p) => isProxyPrinterReady(p));

  const usbBrowserPrinter =
    printers.find(
      (p) =>
        p.name.toLowerCase().includes("caja") &&
        normalizeConnectionType(p.connection_type) === "usb_browser"
    ) ||
    printers.find((p) => normalizeConnectionType(p.connection_type) === "usb_browser");

  if (!proxyPrinter) {
    if (isMobileAndroid()) {
      const target = printers[0];
      const width = normalizePaperWidth(receiptOpts.paperWidth ?? target.paper_width);
      const autoCut = receiptOpts.autoCut ?? target.auto_cut ?? width !== "58mm";
      sendViaRawBT(buildReceiptPayload({ ...receiptOpts, paperWidth: width, autoCut }));
      return true;
    }

    if (usbBrowserPrinter) {
      const width = normalizePaperWidth(
        receiptOpts.paperWidth ?? usbBrowserPrinter.paper_width
      );
      return printReceiptOptionsBrowser({
        ...receiptOpts,
        paperWidth: width,
      });
    }

    return false;
  }

  const width = normalizePaperWidth(receiptOpts.paperWidth ?? proxyPrinter.paper_width);
  const autoCut = receiptOpts.autoCut ?? proxyPrinter.auto_cut ?? width !== "58mm";
  const payload = buildReceiptPayload({
    ...receiptOpts,
    paperWidth: width,
    autoCut,
  });

  if (isMobileAndroid()) {
    sendViaRawBT(payload);
    return true;
  }

  if (normalizeConnectionType(proxyPrinter.connection_type) === "usb_windows") {
    await sendViaWindowsProxy(payload, getWindowsDeviceName(proxyPrinter));
  } else {
    await sendViaHTTP(payload, proxyPrinter.ip_address!, proxyPrinter.port || 9100);
  }
  return true;
}

/**
 * Imprime el recibo de una venta cerrada reutilizando el motor inteligente:
 * - Respeta el modo de salida configurado en la terminal (`auto`, `thermal_queue`, `browser`).
 * - Soporta perfiles `58mm` (32 cols) y `80mm` (48 cols).
 * - Soporta `network` (LAN/IP), `usb_windows` (print-proxy RAW), `usb_browser` (iframe) y `bluetooth_rawbt`.
 */
export async function printSaleReceiptSmart(params: {
  order: Order;
  items: OrderItem[];
  businessInfo: ReceiptBusinessInfo;
  tenantId?: string | null;
  tenantSettings?: Record<string, unknown> | null;
  paperWidth?: PrinterPaperWidth;
  outputMode?: ReceiptOutputMode;
  tableName?: string;
  staffName?: string;
  cashReceived?: number;
  changeAmount?: number;
  discountAmount?: number;
  discountLabel?: string;
  paymentSplits?: PaymentSplitEntry[];
}): Promise<void> {
  const {
    order,
    items,
    businessInfo,
    tenantId,
    tenantSettings,
    paperWidth,
    outputMode,
    tableName,
    staffName,
    cashReceived,
    changeAmount,
    discountAmount,
    discountLabel,
    paymentSplits,
  } = params;

  const effectiveTenantId = tenantId ?? order.tenant_id ?? null;
  const resolvedMode: ReceiptOutputMode = outputMode ?? getReceiptOutputMode(effectiveTenantId);
  const effectivePaperWidth: PrinterPaperWidth =
    paperWidth ?? getReceiptPaperWidth(effectiveTenantId, tenantSettings);

  const openBrowserFallback = (overrideWidth?: PrinterPaperWidth) => {
    const ok = printSaleSummary({
      order,
      items,
      tableName,
      staffName,
      businessInfo,
      cashReceived,
      changeAmount,
      discountAmount,
      discountLabel,
      paymentSplits,
      paperWidth: overrideWidth ?? effectivePaperWidth,
    });
    if (!ok) {
      toast.warning("Permite ventanas emergentes para imprimir el recibo de venta.");
    }
  };

  if (resolvedMode === "browser") {
    openBrowserFallback();
    return;
  }

  const printers = await fetchTenantPrintersSafe(effectiveTenantId, true);

  const preferredPrinter =
    printers.find((p) => p.name.toLowerCase().includes("caja")) || printers[0];

  const proxyPrinter =
    printers.find((p) => p.name.toLowerCase().includes("caja") && isProxyPrinterReady(p)) ||
    printers.find((p) => isProxyPrinterReady(p));

  const usbBrowserPrinter =
    printers.find(
      (p) =>
        p.name.toLowerCase().includes("caja") &&
        normalizeConnectionType(p.connection_type) === "usb_browser"
    ) ||
    printers.find((p) => normalizeConnectionType(p.connection_type) === "usb_browser");

  const btPrinter =
    printers.find(
      (p) =>
        p.name.toLowerCase().includes("caja") &&
        normalizeConnectionType(p.connection_type) === "bluetooth_rawbt"
    ) ||
    printers.find(
      (p) => normalizeConnectionType(p.connection_type) === "bluetooth_rawbt"
    );

  const chosen = proxyPrinter || btPrinter || usbBrowserPrinter || preferredPrinter;
  const chosenWidth = normalizePaperWidth(chosen?.paper_width ?? effectivePaperWidth);
  const chosenAutoCut = chosen?.auto_cut ?? chosenWidth !== "58mm";

  const subtotalSum = items.reduce((s, i) => s + i.quantity * i.unit_price, 0);
  const tipPct =
    subtotalSum > 0 && Number(order.tip_amount || 0) > 0
      ? Math.round(
          (Number(order.tip_amount) /
            Math.max(1, subtotalSum - Number(discountAmount || 0))) *
            100
        )
      : 0;

  const receiptOpts: PrintReceiptOptions = {
    restaurantName: businessInfo.name || "COMPROBANTE DE VENTA",
    nit: businessInfo.nit || "",
    address: businessInfo.address || "",
    phone: businessInfo.phone || "",
    taxRegime: businessInfo.taxRegime || "",
    posResolution: businessInfo.posResolution || "",
    slogan: businessInfo.slogan || "",
    footerMessage: businessInfo.footerMessage || "Gracias por su compra",
    tableName: tableName || "CAJA",
    orderNumber: order.order_number,
    waiterName: staffName || "Caja",
    items: items.map((i) => ({
      name: i.product_name,
      quantity: i.quantity,
      unit_price: i.unit_price,
    })),
    tipPercentage: tipPct,
    paymentMethod: order.payment_method || undefined,
    cashReceived,
    changeAmount,
    discountAmount,
    discountLabel,
    paymentSplits,
    clientName: order.client_name || undefined,
    isPaidReceipt: true,
    paperWidth: chosenWidth,
    autoCut: chosenAutoCut,
  };

  // Si no hay impresora por proxy y hay una USB vía navegador:
  // - en el PC con Modo Impresión o modo `auto` local: imprime directo por iframe
  // - desde un celular/tablet con modo `thermal_queue`: encola en print_jobs para la caja
  if (!proxyPrinter && usbBrowserPrinter) {
    if (
      resolvedMode === "thermal_queue" &&
      !isLocalPrintListenerEnabled(effectiveTenantId) &&
      !isMobileAndroid()
    ) {
      const queued = await enqueueReceiptPrint(receiptOpts, effectiveTenantId);
      if (queued) {
        toast.success(`Recibo #${order.order_number} enviado a la cola de impresión`, {
          description: "Se imprimirá automáticamente en el equipo de caja.",
        });
        return;
      }
    }
    if (isMobileAndroid() && !isLocalPrintListenerEnabled(effectiveTenantId)) {
      const queued = await enqueueReceiptPrint(receiptOpts, effectiveTenantId);
      if (queued) {
        toast.success(`Recibo #${order.order_number} enviado a la caja`);
        return;
      }
    }
    openBrowserFallback(normalizePaperWidth(usbBrowserPrinter.paper_width ?? effectivePaperWidth));
    return;
  }

  const canUseThermal = Boolean(
    proxyPrinter || (isMobileAndroid() && (btPrinter || printers.length > 0))
  );

  if (canUseThermal) {
    if (isMobileAndroid()) {
      sendViaRawBT(buildReceiptPayload(receiptOpts));
      toast.success(`Recibo #${order.order_number} enviado vía RawBT (${chosenWidth})`);
      return;
    }

    if (isLocalPrintListenerEnabled(effectiveTenantId)) {
      try {
        const payload = buildReceiptPayload(receiptOpts);
        if (normalizeConnectionType(proxyPrinter!.connection_type) === "usb_windows") {
          await sendViaWindowsProxy(payload, getWindowsDeviceName(proxyPrinter!));
        } else {
          await sendViaHTTP(payload, proxyPrinter!.ip_address!, proxyPrinter!.port || 9100);
        }
        toast.success(`Recibo #${order.order_number} enviado a impresora térmica (${chosenWidth})`);
        return;
      } catch {
        if (resolvedMode === "thermal_queue") {
          return;
        }
        openBrowserFallback(chosenWidth);
        return;
      }
    } else {
      const queued = await enqueueReceiptPrint(receiptOpts, effectiveTenantId);
      if (queued) {
        toast.success(`Recibo #${order.order_number} enviado a la cola de impresión`, {
          description: "Se imprimirá automáticamente en el equipo de caja con Modo Impresión activo.",
        });
        return;
      }
      if (resolvedMode === "thermal_queue") {
        toast.error("No se pudo enviar el recibo a la cola de impresión térmica.");
        return;
      }
    }
  }

  if (resolvedMode === "thermal_queue") {
    toast.warning("No hay impresora térmica activa", {
      description:
        "Configura una impresora en Configuración → Impresoras o cambia la salida de recibos a Automática / Navegador.",
    });
    return;
  }

  openBrowserFallback();
}

