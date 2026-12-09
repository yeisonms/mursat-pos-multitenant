import { supabase } from "@/integrations/supabase/client";
import {
  printSaleSummary,
  type ReceiptBusinessInfo,
  type PaymentSplitEntry,
} from "@/lib/printableSummary";
import type { Order, OrderItem } from "@/types/database";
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

/**
 * Detect if running on Android mobile (likely has RawBT)
 */
function isMobileAndroid(): boolean {
  return /Android/i.test(navigator.userAgent);
}

/**
 * Build the ESC/POS binary payload for a single printer target
 */
function buildTicketPayload(
  target: PrinterTarget,
  opts: Omit<PrintComandaOptions, "items">
): Uint8Array {
  const encoder = new TextEncoder();
  const ESC = 0x1B;
  const GS = 0x1D;
  const parts: Uint8Array[] = [];

  // ESC @ — Initialize printer
  parts.push(new Uint8Array([ESC, 0x40]));

  // === HEADER: Order label in double size + bold ===
  parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
  parts.push(new Uint8Array([GS, 0x21, 0x11]));  // Double height+width
  parts.push(encoder.encode(`${opts.orderLabel}\n`));
  parts.push(new Uint8Array([GS, 0x21, 0x00]));  // Normal size
  parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF

  // === Client name ===
  const displayClient = opts.clientName || "Cliente Ocasional";
  parts.push(encoder.encode(`Cliente: ${displayClient}\n`));

  // === Delivery details (only for domicilio) ===
  if (opts.orderType === "domicilio") {
    if (opts.deliveryAddress) {
      parts.push(encoder.encode(`Dir: ${opts.deliveryAddress}\n`));
    }
    if (opts.deliveryPhone) {
      parts.push(encoder.encode(`Tel: ${opts.deliveryPhone}\n`));
    }
  }

  // === Waiter / Attendant ===
  if (opts.waiterName) {
    parts.push(encoder.encode(`Atendido por: ${opts.waiterName}\n`));
  }

  // === Printer destination ===
  parts.push(encoder.encode(`>> ${target.printer_name.toUpperCase()} <<\n`));

  // === Date/time ===
  parts.push(encoder.encode(`${new Date().toLocaleString("es-CO")}\n`));

  // Separator
  parts.push(encoder.encode("================================\n"));

  // === Items with notes and modifiers ===
  for (const item of target.items) {
    parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
    parts.push(new Uint8Array([GS, 0x21, 0x11]));  // Double height+width
    parts.push(encoder.encode(`${item.quantity}x ${item.product_name}\n`));
    parts.push(new Uint8Array([GS, 0x21, 0x00]));  // Normal size
    parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF

    // Print modifiers, if any
    if (item.modifiers && item.modifiers.length > 0) {
      parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
      parts.push(new Uint8Array([ESC, 0x4D, 0x01])); // Font B (smaller base font)
      parts.push(new Uint8Array([GS, 0x21, 0x11]));  // Double height+width (scales Font B to be intermediate size)
      for (const mod of item.modifiers) {
        parts.push(encoder.encode(`  + ${mod.option_name.toUpperCase()}\n`));
      }
      parts.push(new Uint8Array([GS, 0x21, 0x00]));  // Normal size
      parts.push(new Uint8Array([ESC, 0x4D, 0x00])); // Reset to Font A
      parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF
    }

    if (item.notes) {
      parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
      parts.push(new Uint8Array([ESC, 0x4D, 0x01])); // Font B (smaller base font)
      parts.push(new Uint8Array([GS, 0x21, 0x11]));  // Double height+width (scales Font B to be intermediate size)
      parts.push(encoder.encode(`  >>> ${item.notes.toUpperCase()}\n`));
      parts.push(new Uint8Array([GS, 0x21, 0x00]));  // Normal size
      parts.push(new Uint8Array([ESC, 0x4D, 0x00])); // Reset to Font A
      parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF
    }
  }

  // Separator
  parts.push(encoder.encode("================================\n"));

  // === General notes ===
  if (opts.generalNotes) {
    parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
    parts.push(encoder.encode("NOTAS DEL PEDIDO:\n"));
    parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF
    parts.push(encoder.encode(`${opts.generalNotes}\n`));
    parts.push(encoder.encode("================================\n"));
  }

  // === TOTAL (solo para Domicilios y Mostrador) ===
  if ((opts.orderType === "domicilio" || opts.orderType === "recoger") && opts.totalAmount !== undefined) {
    parts.push(new Uint8Array([ESC, 0x61, 0x02])); // R / Right align
    parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold ON
    parts.push(new Uint8Array([GS, 0x21, 0x11]));  // Double height+width
    parts.push(encoder.encode(`TOTAL COBRAR: $${opts.totalAmount.toLocaleString("es-CO")}\n`));
    parts.push(new Uint8Array([GS, 0x21, 0x00]));  // Normal size
    parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold OFF
    parts.push(new Uint8Array([ESC, 0x61, 0x00])); // L / Left align
  }

  // Extra line feeds so text doesn't get cut
  parts.push(encoder.encode("\n\n\n\n\n"));

  // GS V 0 — Full cut
  parts.push(new Uint8Array([GS, 0x56, 0x00]));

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
export async function printComanda(opts: PrintComandaOptions): Promise<void> {
  try {
    // Send to Supabase to be picked up by the desktop listener
    const { error } = await supabase.from('print_jobs').insert({ 
      payload: opts as any,
      status: 'pending'
    });
    if (error) throw error;
    console.log("✅ Trabajo de impresión enviado a la nube");
  } catch (err) {
    console.error("❌ Error enviando trabajo de impresión:", err);
    toast.error("Error de impresión", {
      description: "No se pudo enviar el ticket a la cola en la nube.",
    });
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

  // Fetch all available printers first
  const { data: allPrinters, error: pErr } = await supabase
    .from("printers")
    .select("id, name, ip_address, port");

  if (pErr) {
    console.error("❌ Error consultando printers:", pErr);
    return;
  }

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

  // Build printer groups
  const printerMap = new Map<string, PrinterTarget>();
  for (const p of allPrinters) {
    if (!p.ip_address) continue;
    printerMap.set(p.id, {
      printer_id: p.id,
      printer_name: p.name,
      ip_address: p.ip_address,
      port: p.port || 9100,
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

  console.log(`🖨️ [executePrintJob] Enviando comanda a ${targets.length} impresora(s):`, targets.map(t => `${t.printer_name} (${t.items.length} items)`));

  const useRawBT = isMobileAndroid();

  if (useRawBT) {
    // RawBT: send sequentially (each opens the app)
    for (const target of targets) {
      try {
        const payload = buildTicketPayload(target, opts);
        sendViaRawBT(payload);
        console.log(`✅ Comanda enviada via RawBT a ${target.printer_name}`);
        // Small delay between prints for RawBT to process
        await new Promise((r) => setTimeout(r, 500));
      } catch (err) {
        console.error(`❌ Error enviando via RawBT a ${target.printer_name}:`, err);
      }
    }
  } else {
    // HTTP: send in parallel
    const promises = targets.map(async (target) => {
      try {
        const payload = buildTicketPayload(target, opts);
        await sendViaHTTP(payload, target.ip_address, target.port);
        console.log(`✅ Comanda enviada a ${target.printer_name} (${target.ip_address})`);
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
export async function reprintOrder(orderId: string): Promise<void> {
  try {
    const { data: order, error: orderErr } = await supabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (orderErr || !order) {
      console.error("❌ Elemento order no encontrado:", orderErr);
      return;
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
      .eq("status", "activo");

    if (itemsErr || !itemsData || itemsData.length === 0) {
      console.warn("⚠️ Sin items para imprimir");
      return;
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

    const typeLabel = order.type === "domicilio" ? "DOMICILIO" : order.type === "recoger" ? "RECOGER" : "MESA";
    const orderLabel = `${typeLabel} #${order.order_number}`;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const printItems: PrintItem[] = itemsData.map((row: any) => ({
      product_id: row.product_id,
      product_name: row.products?.name || "Producto",
      quantity: row.quantity,
      notes: row.notes || null,
      category_id: row.products?.category_id || null,
      modifiers: row.modifiers || [],
    }));

    await printComanda({
      items: printItems,
      orderLabel,
      clientName: order.client_name || undefined,
      waiterName,
      orderType: order.type as "mesa" | "domicilio" | "recoger",
      deliveryAddress: order.delivery_address,
      deliveryPhone: order.delivery_phone,
      generalNotes: order.general_notes,
      totalAmount: order.total_amount,
    });
  } catch (err) {
    console.error("Error en reprintOrder:", err);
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
}

export function buildReceiptPayload(opts: PrintReceiptOptions): Uint8Array {
  const encoder = new TextEncoder();

  // Helper to remove accents/special chars to prevent 
  // garbage output on standard ESC/POS printers, 
  // and handle literal "\\n" strings from DB
  const encodeText = (text: string) => {
    const cleanStr = text
      .replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i').replace(/ó/g, 'o').replace(/ú/g, 'u')
      .replace(/Á/g, 'A').replace(/É/g, 'E').replace(/Í/g, 'I').replace(/Ó/g, 'O').replace(/Ú/g, 'U')
      .replace(/ñ/g, 'n').replace(/Ñ/g, 'N');
    return encoder.encode(cleanStr);
  };

  const ESC = 0x1B;
  const GS = 0x1D;
  const parts: Uint8Array[] = [];

  parts.push(new Uint8Array([ESC, 0x40])); // Init

  // Center alignment
  parts.push(new Uint8Array([ESC, 0x61, 0x01]));

  // Header (Normal size, just bold)
  parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold
  parts.push(encodeText(`${opts.restaurantName}\n`));
  parts.push(new Uint8Array([ESC, 0x45, 0x00])); // Bold off

  if (opts.nit) parts.push(encodeText(`NIT: ${opts.nit}\n`));
  if (opts.taxRegime) parts.push(encodeText(`${opts.taxRegime}\n`));
  if (opts.address) parts.push(encodeText(`Dir: ${opts.address}\n`));
  if (opts.phone) parts.push(encodeText(`Tel: ${opts.phone}\n`));
  if (opts.posResolution) parts.push(encodeText(`Res: ${opts.posResolution}\n`));

  parts.push(encodeText("\n"));

  // Left alignment for details
  parts.push(new Uint8Array([ESC, 0x61, 0x00]));

  if (opts.isPaidReceipt) {
    parts.push(encodeText(`RECIBO DE VENTA #${opts.orderNumber}\n`));
    if (opts.clientName) parts.push(encodeText(`CLIENTE: ${opts.clientName}\n`));
  } else {
    parts.push(encodeText(`MESA: ${opts.tableName}     ORDEN: #${opts.orderNumber}\n`));
  }
  parts.push(encodeText(`FECHA: ${new Date().toLocaleString("es-CO")}\n`));
  parts.push(encodeText(`ATENDIO: ${opts.waiterName}\n`));
  if (opts.paymentMethod) {
    parts.push(encodeText(`PAGO: ${opts.paymentMethod}\n`));
  }
  parts.push(encodeText("--------------------------------\n"));

  parts.push(encodeText("CANT | DESCRIPCION    | SUBTOTAL\n"));
  parts.push(encodeText("--------------------------------\n"));

  let subtotal = 0;
  for (const item of opts.items) {
    const itemSub = item.quantity * item.unit_price;
    subtotal += itemSub;
    const qtyStr = item.quantity.toString().padEnd(4);
    let nameStr = item.name.substring(0, 14).padEnd(14);
    const subStr = itemSub.toLocaleString("es-CO").padStart(10);

    parts.push(encodeText(`${qtyStr} | ${nameStr} | ${subStr}\n`));

    // If name is longer than 14, print the rest on next line
    if (item.name.length > 14) {
      const rest = item.name.substring(14, 28);
      parts.push(encodeText(`     | ${rest}\n`));
    }
  }

  parts.push(encodeText("--------------------------------\n"));

  // Right alignment for totals
  parts.push(new Uint8Array([ESC, 0x61, 0x02]));
  parts.push(encodeText(`SUBTOTAL: $ ${subtotal.toLocaleString("es-CO")}\n`));

  const discount = Math.max(0, Math.min(subtotal, Number(opts.discountAmount || 0)));
  if (discount > 0) {
    const dLabel = opts.discountLabel ? ` (${opts.discountLabel})` : "";
    parts.push(encodeText(`DESCUENTO${dLabel}: -$ ${discount.toLocaleString("es-CO")}\n`));
  }

  const netSubtotal = Math.max(0, subtotal - discount);
  let tip = 0;
  if (opts.tipPercentage > 0) {
    tip = Math.round(netSubtotal * (opts.tipPercentage / 100));
    parts.push(encodeText(`PROPINA (${opts.tipPercentage}%): $ ${tip.toLocaleString("es-CO")}\n`));
  }

  const total = netSubtotal + tip;
  parts.push(new Uint8Array([ESC, 0x45, 0x01])); // Bold
  parts.push(new Uint8Array([GS, 0x21, 0x01]));  // Double height
  parts.push(encodeText(`TOTAL: $ ${total.toLocaleString("es-CO")}\n`));
  parts.push(new Uint8Array([GS, 0x21, 0x00]));
  parts.push(new Uint8Array([ESC, 0x45, 0x00]));

  if (opts.paymentSplits && opts.paymentSplits.length > 1) {
    for (const split of opts.paymentSplits) {
      parts.push(encodeText(`${split.method}: $ ${Math.round(split.amount).toLocaleString("es-CO")}\n`));
    }
  }

  if (opts.cashReceived !== undefined && opts.cashReceived > 0) {
    const chg = Math.max(0, opts.changeAmount ?? opts.cashReceived - total);
    parts.push(encodeText(`RECIBIDO: $ ${opts.cashReceived.toLocaleString("es-CO")}\n`));
    parts.push(encodeText(`CAMBIO: $ ${chg.toLocaleString("es-CO")}\n`));
  }

  parts.push(encodeText("\n"));

  // Center alignment for footer
  parts.push(new Uint8Array([ESC, 0x61, 0x01]));
  if (opts.slogan) parts.push(encodeText(`${opts.slogan}\n`));
  if (opts.footerMessage) {
    parts.push(encodeText("\n"));
    // Handle literal "\n" strings that might come from the database text field
    const msgLines = opts.footerMessage.replace(/\\n/g, '\n').split('\n');
    for (const line of msgLines) {
      parts.push(encodeText(`${line}\n`));
    }
  }

  if (!opts.isPaidReceipt) {
    parts.push(encoder.encode("\nDOCUMENTO NO VALIDO COMO FACTURA\n"));
  }

  parts.push(encoder.encode("\n\n\n\n\n")); // Feed
  parts.push(new Uint8Array([GS, 0x56, 0x00])); // Cut

  const totalLen = parts.reduce((s, p) => s + p.length, 0);
  const payload = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    payload.set(p, offset);
    offset += p.length;
  }
  return payload;
}

export async function printControlReceipt(opts: PrintReceiptOptions): Promise<void> {
  const { data: printers, error } = await supabase
    .from("printers")
    .select("id, name, ip_address, port");

  if (error || !printers || printers.length === 0) {
    console.warn("⚠️ No printers found to print the receipt.");
    toast.error("No hay impresoras configuradas.");
    return;
  }

  // Try to find a printer named "caja" or use the first available IP printer
  let targetPrinter = printers.find(p => p.name.toLowerCase().includes("caja") && p.ip_address);
  if (!targetPrinter) {
    targetPrinter = printers.find(p => p.ip_address);
  }

  if (!targetPrinter) {
    if (isMobileAndroid()) {
      // In RawBT any printer can be used without explicitly knowing the IP
      targetPrinter = printers[0];
    } else {
      toast.error("Ninguna impresora tiene dirección IP configurada.");
      return;
    }
  }

  const payload = buildReceiptPayload(opts);

  if (isMobileAndroid()) {
    try {
      sendViaRawBT(payload);
      console.log(`✅ Pre-cuenta enviada via RawBT`);
    } catch (err) {
      console.error(`❌ Error enviando via RawBT:`, err);
    }
  } else {
    try {
      await sendViaHTTP(payload, targetPrinter.ip_address!, targetPrinter.port || 9100);
      console.log(`✅ Pre-cuenta enviada a ${targetPrinter.name}`);
      toast.success("Imprimiendo cuenta...");
    } catch (err) {
      console.error(`❌ Error enviando a ${targetPrinter.name}:`, err);
    }
  }
}

/**
 * Ejecuta la impresión térmica ESC/POS de un recibo de venta desde la estación con impresora
 * (invocado directamente o por PrintListener al recibir un trabajo `kind: "receipt"`).
 */
export async function executeReceiptPrintJob(
  receiptOpts: PrintReceiptOptions,
  tenantId?: string | null
): Promise<boolean> {
  let query = supabase
    .from("printers")
    .select("id, name, ip_address, port")
    .eq("is_active", true);
  if (tenantId) query = query.eq("tenant_id", tenantId);

  const { data: printers, error } = await query;
  if (error || !printers || printers.length === 0) {
    return false;
  }

  const targetPrinter =
    printers.find((p) => p.name.toLowerCase().includes("caja") && p.ip_address) ||
    printers.find((p) => p.ip_address) ||
    (isMobileAndroid() ? printers[0] : null);

  if (!targetPrinter) {
    return false;
  }

  const payload = buildReceiptPayload(receiptOpts);
  if (isMobileAndroid()) {
    sendViaRawBT(payload);
    return true;
  }

  await sendViaHTTP(payload, targetPrinter.ip_address!, targetPrinter.port || 9100);
  return true;
}

/**
 * Imprime el recibo de una venta cerrada reutilizando el mismo motor de las heladerías:
 * - Respeta el modo de salida configurado en la terminal (`auto`, `thermal_queue`, `browser`).
 * - Si hay impresora térmica IP activa (o Android RawBT):
 *   - En la PC con "Modo Impresión" activo, imprime directo por HTTP/ESC-POS sin abrir ventanas.
 *   - En otras terminales (tablets, celulares o cajas secundarias), encola el recibo en `print_jobs`
 *     para que el `PrintListener` de la caja principal lo imprima automáticamente.
 * - Solo abre la tirilla 80mm del navegador si el modo es `browser` o si está en `auto` sin impresora IP.
 */
export async function printSaleReceiptSmart(params: {
  order: Order;
  items: OrderItem[];
  businessInfo: ReceiptBusinessInfo;
  tenantId?: string | null;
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

  const openBrowserFallback = () => {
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
    });
    if (!ok) {
      toast.warning("Permite ventanas emergentes para imprimir el recibo de venta.");
    }
  };

  if (resolvedMode === "browser") {
    openBrowserFallback();
    return;
  }

  let printerQuery = supabase
    .from("printers")
    .select("id, name, ip_address, port")
    .eq("is_active", true);
  if (effectiveTenantId) {
    printerQuery = printerQuery.eq("tenant_id", effectiveTenantId);
  }
  const { data: printers } = await printerQuery;

  const ipPrinter =
    (printers || []).find((p) => p.name.toLowerCase().includes("caja") && p.ip_address) ||
    (printers || []).find((p) => p.ip_address);

  const canUseThermal = Boolean(ipPrinter || (isMobileAndroid() && (printers || []).length > 0));

  if (canUseThermal) {
    const subtotalSum = items.reduce((s, i) => s + i.quantity * i.unit_price, 0);
    const tipPct =
      subtotalSum > 0 && Number(order.tip_amount || 0) > 0
        ? Math.round((Number(order.tip_amount) / Math.max(1, subtotalSum - Number(discountAmount || 0))) * 100)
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
    };

    if (isMobileAndroid()) {
      sendViaRawBT(buildReceiptPayload(receiptOpts));
      toast.success(`Recibo #${order.order_number} enviado vía RawBT`);
      return;
    }

    // Si este equipo tiene el Modo Impresión activo (PrintListener), imprime directo al proxy local;
    // si es otra terminal (ej. celular/tablet/otra caja), lo encola en print_jobs como en heladerías.
    if (isLocalPrintListenerEnabled(effectiveTenantId)) {
      try {
        await sendViaHTTP(
          buildReceiptPayload(receiptOpts),
          ipPrinter!.ip_address!,
          ipPrinter!.port || 9100
        );
        toast.success(`Recibo #${order.order_number} enviado a impresora térmica`);
        return;
      } catch {
        if (resolvedMode === "thermal_queue") {
          return;
        }
        openBrowserFallback();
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
    toast.warning("No hay impresora térmica IP activa", {
      description:
        "Configura una impresora en Configuración → Impresoras o cambia la salida de recibos a Automática / Navegador.",
    });
    return;
  }

  openBrowserFallback();
}

