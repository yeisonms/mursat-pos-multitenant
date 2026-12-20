import { format } from "date-fns";
import type { Order, OrderItem, PrinterPaperWidth } from "@/types/database";
import type { CashRegisterBreakdown, CashRegisterRecord } from "@/lib/cashRegister";

export interface ReceiptBusinessInfo {
  name?: string | null;
  logoUrl?: string | null;
  nit?: string | null;
  address?: string | null;
  phone?: string | null;
  taxRegime?: string | null;
  posResolution?: string | null;
  slogan?: string | null;
  footerMessage?: string | null;
}

export function calculateCashChange(
  grandTotal: number,
  paidWith: number | null | undefined
): { received: number; change: number; isSufficient: boolean } {
  const total = Math.max(0, Number(grandTotal || 0));
  if (paidWith === null || paidWith === undefined || Number.isNaN(Number(paidWith))) {
    return { received: total, change: 0, isSufficient: true };
  }
  const received = Math.max(0, Number(paidWith));
  const change = received - total;
  return {
    received,
    change,
    isSufficient: received >= total,
  };
}

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function money(value: number | null | undefined): string {
  const num = Math.round(Number(value || 0));
  const sign = num < 0 ? "-" : "";
  return `${sign}$${Math.abs(num).toLocaleString("es-CO")}`;
}

export function buildThermalPrintDocumentHtml(
  title: string,
  bodyHtml: string,
  paperWidth: PrinterPaperWidth = "80mm",
  autoPrint = true
): string {
  const is58 = paperWidth === "58mm";
  const styles = is58
    ? `
    @page { size: 58mm auto; margin: 1.5mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 10px;
      color: #000;
      margin: 0;
      padding: 4px;
      width: 48mm;
      max-width: 190px;
      line-height: 1.25;
      box-sizing: border-box;
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .title { font-size: 12px; font-weight: 700; margin-bottom: 2px; word-break: break-word; }
    .sub { font-size: 9px; color: #222; word-break: break-word; }
    .sep { border-top: 1px dashed #000; margin: 5px 0; }
    .row { display: flex; justify-content: space-between; gap: 4px; margin: 2px 0; }
    .row > span:first-child { min-width: 0; overflow-wrap: anywhere; }
    .row > span:last-child { white-space: nowrap; flex-shrink: 0; }
    .row-sm { display: flex; justify-content: space-between; gap: 4px; margin: 1.5px 0; font-size: 9px; padding-left: 6px; color: #222; }
    .row-sm > span:first-child { min-width: 0; overflow-wrap: anywhere; }
    .row-sm > span:last-child { white-space: nowrap; flex-shrink: 0; }
    .total { font-size: 12px; font-weight: 700; margin-top: 3px; }
    .section { font-weight: 700; text-transform: uppercase; font-size: 9.5px; margin: 4px 0 2px; }
    .receipt-logo { max-width: 90px !important; max-height: 42px !important; }
    @media print {
      body { padding: 0; width: 100%; max-width: 48mm; }
    }
  `
    : `
    @page { size: 80mm auto; margin: 4mm; }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 12px;
      color: #111;
      margin: 0;
      padding: 12px;
      max-width: 300px;
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .title { font-size: 15px; font-weight: 700; margin-bottom: 2px; }
    .sub { font-size: 11px; color: #444; }
    .sep { border-top: 1px dashed #333; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; gap: 8px; margin: 3px 0; }
    .row > span:first-child { min-width: 0; overflow-wrap: anywhere; }
    .row > span:last-child { white-space: nowrap; flex-shrink: 0; }
    .row-sm { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; font-size: 11px; padding-left: 10px; color: #333; }
    .row-sm > span:first-child { min-width: 0; overflow-wrap: anywhere; }
    .row-sm > span:last-child { white-space: nowrap; flex-shrink: 0; }
    .total { font-size: 14px; font-weight: 700; margin-top: 4px; }
    .section { font-weight: 700; text-transform: uppercase; font-size: 11px; margin: 6px 0 3px; }
    @media print {
      body { padding: 0; max-width: none; }
    }
  `;

  const autoPrintScript = autoPrint
    ? `
  <script>
    window.onafterprint = function() {
      setTimeout(function() { try { window.close(); } catch (e) {} }, 300);
    };
    window.onload = function() {
      setTimeout(function() { window.print(); }, 150);
    };
  </script>`
    : "";

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>${styles}</style>
</head>
<body>
  ${bodyHtml}${autoPrintScript}
</body>
</html>`;
}

function openThermalPrintPopup(
  title: string,
  bodyHtml: string,
  paperWidth: PrinterPaperWidth = "80mm"
): boolean {
  const popupWidth = paperWidth === "58mm" ? 300 : 380;
  const win = window.open("", "_blank", `width=${popupWidth},height=640`);
  if (!win) return false;

  win.document.open();
  win.document.write(buildThermalPrintDocumentHtml(title, bodyHtml, paperWidth, true));
  win.document.close();
  return true;
}

// Cola secuencial en memoria para evitar que dos comandas/recibos seguidos
// se pisen dentro del navegador al imprimir por iframe oculto.
let browserPrintQueue: Promise<void> = Promise.resolve();

function runDesktopIframePrint(
  title: string,
  bodyHtml: string,
  paperWidth: PrinterPaperWidth
): Promise<void> {
  return new Promise((resolve) => {
    try {
      const iframe = document.createElement("iframe");
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.style.opacity = "0";
      iframe.style.pointerEvents = "none";
      document.body.appendChild(iframe);

      const frameWin = iframe.contentWindow;
      const frameDoc = frameWin?.document;
      if (!frameWin || !frameDoc) {
        iframe.remove();
        openThermalPrintPopup(title, bodyHtml, paperWidth);
        resolve();
        return;
      }

      let finished = false;
      let releaseTimer: number | undefined;
      let removeTimer: number | undefined;
      const finishJob = (delayBeforeRemoveMs = 300) => {
        if (finished) return;
        finished = true;
        if (releaseTimer !== undefined) window.clearTimeout(releaseTimer);
        if (removeTimer !== undefined) window.clearTimeout(removeTimer);
        removeTimer = window.setTimeout(() => {
          try {
            iframe.remove();
          } catch {
            // ignore cleanup errors
          }
          resolve();
        }, delayBeforeRemoveMs);
      };

      // Safety timer: never block the queue if a browser fails to emit afterprint
      releaseTimer = window.setTimeout(() => finishJob(500), 2500);
      frameWin.addEventListener("afterprint", () => finishJob(300), { once: true });

      frameDoc.open();
      frameDoc.write(buildThermalPrintDocumentHtml(title, bodyHtml, paperWidth, false));
      frameDoc.close();

      let printed = false;
      const triggerPrint = () => {
        if (printed) return;
        printed = true;
        window.setTimeout(() => {
          try {
            frameWin.focus();
            frameWin.print();
          } catch {
            openThermalPrintPopup(title, bodyHtml, paperWidth);
            finishJob(0);
          }
        }, 150);
      };

      const images = Array.from(frameDoc.images || []).filter((img) => !img.complete);
      if (images.length === 0) {
        triggerPrint();
      } else {
        let pending = images.length;
        const imgTimeout = window.setTimeout(triggerPrint, 800);
        const onDone = () => {
          pending -= 1;
          if (pending <= 0) {
            window.clearTimeout(imgTimeout);
            triggerPrint();
          }
        };
        for (const img of images) {
          img.addEventListener("load", onDone, { once: true });
          img.addEventListener("error", onDone, { once: true });
        }
      }
    } catch {
      openThermalPrintPopup(title, bodyHtml, paperWidth);
      resolve();
    }
  });
}

function openThermalPrintWindow(
  title: string,
  bodyHtml: string,
  paperWidth: PrinterPaperWidth = "80mm"
): boolean {
  const isDesktop =
    typeof document !== "undefined" &&
    typeof navigator !== "undefined" &&
    !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  if (isDesktop && document.body) {
    browserPrintQueue = browserPrintQueue
      .then(() => runDesktopIframePrint(title, bodyHtml, paperWidth))
      .then(() => new Promise<void>((r) => window.setTimeout(r, 250)))
      .catch(() => undefined);
    return true;
  }

  return openThermalPrintPopup(title, bodyHtml, paperWidth);
}

export interface PaymentSplitEntry {
  method: string;
  amount: number;
}

export function buildSaleSummaryHtml(params: {
  order: Order;
  items: OrderItem[];
  tableName?: string;
  staffName?: string;
  businessInfo?: ReceiptBusinessInfo;
  cashReceived?: number;
  changeAmount?: number;
  discountAmount?: number;
  discountLabel?: string;
  paymentSplits?: PaymentSplitEntry[];
}): string {
  const {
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
  } = params;

  const businessTitle = (businessInfo?.name || "COMPROBANTE DE VENTA").toUpperCase();
  const typeLabel =
    order.type === "mesa"
      ? "Mesa"
      : order.type === "domicilio"
      ? "Domicilio"
      : "Mostrador / Caja";

  const itemsHtml = items
    .map((item) => {
      const lineTotal = Number(item.quantity || 0) * Number(item.unit_price || 0);
      const modsHtml = Array.isArray(item.modifiers)
        ? item.modifiers
            .map(
              (m) =>
                `<div class="row-sm"><span>+ ${escapeHtml(m.option_name)}</span><span>${
                  Number(m.price_extra) > 0 ? money(m.price_extra) : ""
                }</span></div>`
            )
            .join("")
        : "";
      return `
        <div class="row">
          <span>${escapeHtml(item.quantity)}x ${escapeHtml(item.product_name)}</span>
          <span class="bold">${escapeHtml(money(lineTotal))}</span>
        </div>
        ${modsHtml}
      `;
    })
    .join("");

  const grandTotal =
    Number(order.total_amount || 0) +
    Number(order.tip_amount || 0) +
    Number(order.delivery_fee || 0);
  const effectiveDiscount = Math.max(0, Number(discountAmount || 0));
  const rawSubtotal = Number(order.total_amount || 0) + effectiveDiscount;
  const splitsHtml =
    paymentSplits && paymentSplits.length > 1
      ? paymentSplits
          .map(
            (s) =>
              `<div class="row-sm"><span>• ${escapeHtml(s.method)}</span><span>${escapeHtml(
                money(s.amount)
              )}</span></div>`
          )
          .join("")
      : "";

  const footerLines = (businessInfo?.footerMessage || "¡Gracias por su compra!")
    .replace(/\\n/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((line) => `<div class="center sub">${escapeHtml(line)}</div>`)
    .join("");

  const logoHtml = businessInfo?.logoUrl
    ? `<img class="receipt-logo" src="${escapeHtml(businessInfo.logoUrl)}" alt="${escapeHtml(businessTitle)}" style="max-width:130px;max-height:60px;object-fit:contain;margin:0 auto 6px;display:block;filter:grayscale(100%) contrast(120%);" />`
    : "";

  return `
    <div class="center">
      ${logoHtml}
      <div class="title">${escapeHtml(businessTitle)}</div>
      ${businessInfo?.nit ? `<div class="sub">NIT: ${escapeHtml(businessInfo.nit)}</div>` : ""}
      ${businessInfo?.taxRegime ? `<div class="sub">${escapeHtml(businessInfo.taxRegime)}</div>` : ""}
      ${businessInfo?.address ? `<div class="sub">Dir: ${escapeHtml(businessInfo.address)}</div>` : ""}
      ${businessInfo?.phone ? `<div class="sub">Tel: ${escapeHtml(businessInfo.phone)}</div>` : ""}
      ${businessInfo?.posResolution ? `<div class="sub">${escapeHtml(businessInfo.posResolution)}</div>` : ""}
      <div class="sub bold" style="margin-top:4px;">Recibo de Venta #${escapeHtml(order.order_number)}</div>
    </div>
    <div class="sep"></div>
    <div class="row"><span>Fecha:</span><span>${escapeHtml(
      format(new Date(order.closed_at || order.created_at), "dd/MM/yyyy HH:mm")
    )}</span></div>
    <div class="row"><span>Canal:</span><span>${escapeHtml(typeLabel)}</span></div>
    ${tableName ? `<div class="row"><span>Mesa:</span><span>${escapeHtml(tableName)}</span></div>` : ""}
    ${order.client_name ? `<div class="row"><span>Cliente:</span><span>${escapeHtml(order.client_name)}</span></div>` : ""}
    ${staffName ? `<div class="row"><span>Atendió:</span><span>${escapeHtml(staffName)}</span></div>` : ""}
    ${order.payment_method ? `<div class="row"><span>Medio de pago:</span><span class="bold">${escapeHtml(order.payment_method)}</span></div>` : ""}
    <div class="sep"></div>
    <div class="section">Detalle</div>
    ${itemsHtml || '<div class="sub">Sin ítems detallados</div>'}
    <div class="sep"></div>
    <div class="row"><span>Subtotal:</span><span>${escapeHtml(money(rawSubtotal))}</span></div>
    ${
      effectiveDiscount > 0
        ? `<div class="row"><span>Descuento${discountLabel ? ` (${escapeHtml(discountLabel)})` : ""}:</span><span>-${escapeHtml(money(effectiveDiscount))}</span></div>`
        : ""
    }
    ${Number(order.delivery_fee) > 0 ? `<div class="row"><span>Envío / Domicilio:</span><span>${escapeHtml(money(order.delivery_fee))}</span></div>` : ""}
    ${Number(order.tip_amount) > 0 ? `<div class="row"><span>Propina:</span><span>${escapeHtml(money(order.tip_amount))}</span></div>` : ""}
    <div class="row total"><span>TOTAL PAGADO:</span><span>${escapeHtml(money(grandTotal))}</span></div>
    ${splitsHtml}
    ${
      cashReceived !== undefined && cashReceived > 0
        ? `
          <div class="row"><span>Efectivo recibido:</span><span>${escapeHtml(money(cashReceived))}</span></div>
          <div class="row bold"><span>Cambio / Devuelta:</span><span>${escapeHtml(money(Math.max(0, changeAmount ?? cashReceived - grandTotal)))}</span></div>
        `
        : ""
    }
    <div class="sep"></div>
    ${businessInfo?.slogan ? `<div class="center sub bold">${escapeHtml(businessInfo.slogan)}</div>` : ""}
    ${footerLines}
  `;
}

export function printSaleSummary(params: {
  order: Order;
  items: OrderItem[];
  tableName?: string;
  staffName?: string;
  businessInfo?: ReceiptBusinessInfo;
  cashReceived?: number;
  changeAmount?: number;
  discountAmount?: number;
  discountLabel?: string;
  paymentSplits?: PaymentSplitEntry[];
  paperWidth?: PrinterPaperWidth;
}): boolean {
  const html = buildSaleSummaryHtml(params);
  return openThermalPrintWindow(
    `Venta #${params.order.order_number}`,
    html,
    params.paperWidth ?? "80mm"
  );
}

export function printThermalTestReceipt(params: {
  businessName?: string | null;
  paperWidth?: PrinterPaperWidth;
  printerName?: string | null;
}): boolean {
  const width: PrinterPaperWidth = params.paperWidth === "58mm" ? "58mm" : "80mm";
  const cols = width === "58mm" ? 32 : 48;
  const ruler = "1234567890".repeat(Math.ceil(cols / 10)).slice(0, cols);
  const title = (params.businessName || "PRUEBA DE IMPRESION").toUpperCase();
  const bodyHtml = `
    <div class="center">
      <div class="title">${escapeHtml(title)}</div>
      <div class="sub bold">PRUEBA TERMICA ${escapeHtml(width)}</div>
      ${params.printerName ? `<div class="sub">${escapeHtml(params.printerName)}</div>` : ""}
    </div>
    <div class="sep"></div>
    <div class="row"><span>Ancho papel:</span><span class="bold">${escapeHtml(width)}</span></div>
    <div class="row"><span>Columnas ref.:</span><span>${cols}</span></div>
    <div class="row"><span>Fecha:</span><span>${escapeHtml(format(new Date(), "dd/MM/yyyy HH:mm"))}</span></div>
    <div class="sep"></div>
    <div class="section">Regla de ancho</div>
    <div style="font-size:${width === "58mm" ? "8px" : "10px"};letter-spacing:0;overflow-wrap:anywhere;">${escapeHtml(ruler)}</div>
    <div class="sep"></div>
    <div class="row"><span>2x Producto de ejemplo largo</span><span class="bold">$24.000</span></div>
    <div class="row"><span>1x Bebida fria</span><span class="bold">$6.000</span></div>
    <div class="sep"></div>
    <div class="row total"><span>TOTAL:</span><span>$30.000</span></div>
    <div class="sep"></div>
    <div class="center sub">Si el texto y los precios se ven completos sin cortarse, tu impresora quedo lista.</div>
  `;
  return openThermalPrintWindow(`Prueba ${width}`, bodyHtml, width);
}

export function printControlSummaryBrowser(opts: {
  restaurantName: string;
  nit?: string;
  address?: string;
  phone?: string;
  taxRegime?: string;
  posResolution?: string;
  slogan?: string;
  footerMessage?: string;
  tableName: string;
  orderNumber: number;
  waiterName: string;
  items: { name: string; quantity: number; unit_price: number }[];
  tipPercentage: number;
  paperWidth?: PrinterPaperWidth;
}): boolean {
  const subtotal = opts.items.reduce(
    (sum, i) => sum + Number(i.quantity || 0) * Number(i.unit_price || 0),
    0
  );
  const tip = opts.tipPercentage > 0 ? Math.round(subtotal * (opts.tipPercentage / 100)) : 0;
  const total = subtotal + tip;
  const itemsHtml = opts.items
    .map(
      (item) => `
      <div class="row">
        <span>${escapeHtml(item.quantity)}x ${escapeHtml(item.name)}</span>
        <span class="bold">${escapeHtml(money(item.quantity * item.unit_price))}</span>
      </div>`
    )
    .join("");

  const footerLines = (opts.footerMessage || "")
    .replace(/\\n/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((line) => `<div class="center sub">${escapeHtml(line)}</div>`)
    .join("");

  const bodyHtml = `
    <div class="center">
      <div class="title">${escapeHtml((opts.restaurantName || "MI NEGOCIO").toUpperCase())}</div>
      ${opts.nit ? `<div class="sub">NIT: ${escapeHtml(opts.nit)}</div>` : ""}
      ${opts.taxRegime ? `<div class="sub">${escapeHtml(opts.taxRegime)}</div>` : ""}
      ${opts.address ? `<div class="sub">Dir: ${escapeHtml(opts.address)}</div>` : ""}
      ${opts.phone ? `<div class="sub">Tel: ${escapeHtml(opts.phone)}</div>` : ""}
      ${opts.posResolution ? `<div class="sub">${escapeHtml(opts.posResolution)}</div>` : ""}
      <div class="sub bold" style="margin-top:4px;">Control de Mesa / Pre-cuenta</div>
    </div>
    <div class="sep"></div>
    <div class="row"><span>Mesa:</span><span class="bold">${escapeHtml(opts.tableName)}</span></div>
    <div class="row"><span>Orden:</span><span>#${escapeHtml(opts.orderNumber)}</span></div>
    <div class="row"><span>Fecha:</span><span>${escapeHtml(format(new Date(), "dd/MM/yyyy HH:mm"))}</span></div>
    <div class="row"><span>Atendió:</span><span>${escapeHtml(opts.waiterName)}</span></div>
    <div class="sep"></div>
    <div class="section">Detalle</div>
    ${itemsHtml}
    <div class="sep"></div>
    <div class="row"><span>Subtotal:</span><span>${escapeHtml(money(subtotal))}</span></div>
    ${
      tip > 0
        ? `<div class="row"><span>Propina (${escapeHtml(opts.tipPercentage)}%):</span><span>${escapeHtml(money(tip))}</span></div>`
        : ""
    }
    <div class="row total"><span>TOTAL:</span><span>${escapeHtml(money(total))}</span></div>
    <div class="sep"></div>
    ${opts.slogan ? `<div class="center sub bold">${escapeHtml(opts.slogan)}</div>` : ""}
    ${footerLines}
    <div class="center sub" style="margin-top:4px;">DOCUMENTO NO VALIDO COMO FACTURA</div>
  `;

  return openThermalPrintWindow(
    `Pre-cuenta #${opts.orderNumber}`,
    bodyHtml,
    opts.paperWidth ?? "80mm"
  );
}

export interface BrowserComandaItem {
  product_name: string;
  quantity: number;
  notes?: string | null;
  modifiers?: { option_name?: string }[];
}

export interface BrowserComandaParams {
  orderLabel: string;
  printerName: string;
  items: BrowserComandaItem[];
  clientName?: string;
  waiterName?: string;
  orderType?: "mesa" | "domicilio" | "recoger";
  deliveryAddress?: string | null;
  deliveryPhone?: string | null;
  generalNotes?: string | null;
  totalAmount?: number;
  paperWidth?: PrinterPaperWidth;
}

export function buildComandaBrowserHtml(params: BrowserComandaParams): string {
  const width: PrinterPaperWidth = params.paperWidth === "58mm" ? "58mm" : "80mm";
  const is58 = width === "58mm";
  const itemFont = is58 ? "12px" : "15px";
  const modFont = is58 ? "10px" : "12px";

  const itemsHtml = params.items
    .map((item) => {
      const modsHtml = Array.isArray(item.modifiers)
        ? item.modifiers
            .filter((m) => m && m.option_name)
            .map(
              (m) =>
                `<div style="padding-left:8px;font-size:${modFont};font-weight:700;">+ ${escapeHtml(
                  String(m.option_name).toUpperCase()
                )}</div>`
            )
            .join("")
        : "";
      const notesHtml = item.notes
        ? `<div style="padding-left:8px;font-size:${modFont};font-weight:700;">&gt;&gt;&gt; ${escapeHtml(
            item.notes.toUpperCase()
          )}</div>`
        : "";
      return `
        <div style="margin:4px 0;">
          <div style="font-size:${itemFont};font-weight:800;line-height:1.2;word-break:break-word;">${escapeHtml(
            item.quantity
          )}x ${escapeHtml(item.product_name)}</div>
          ${modsHtml}
          ${notesHtml}
        </div>
      `;
    })
    .join("");

  const showTotal =
    (params.orderType === "domicilio" || params.orderType === "recoger") &&
    params.totalAmount !== undefined;

  return `
    <div class="center">
      <div class="title" style="font-size:${is58 ? "15px" : "18px"};">${escapeHtml(
        params.orderLabel
      )}</div>
      <div class="sub bold">&gt;&gt; ${escapeHtml(params.printerName.toUpperCase())} &lt;&lt;</div>
    </div>
    <div class="sep"></div>
    <div class="row"><span>Cliente:</span><span class="bold">${escapeHtml(
      params.clientName || "Cliente Ocasional"
    )}</span></div>
    ${
      params.orderType === "domicilio" && params.deliveryAddress
        ? `<div class="row"><span>Dir:</span><span>${escapeHtml(params.deliveryAddress)}</span></div>`
        : ""
    }
    ${
      params.orderType === "domicilio" && params.deliveryPhone
        ? `<div class="row"><span>Tel:</span><span>${escapeHtml(params.deliveryPhone)}</span></div>`
        : ""
    }
    ${
      params.waiterName
        ? `<div class="row"><span>Atendió:</span><span>${escapeHtml(params.waiterName)}</span></div>`
        : ""
    }
    <div class="row"><span>Fecha:</span><span>${escapeHtml(
      format(new Date(), "dd/MM/yyyy HH:mm")
    )}</span></div>
    <div class="sep"></div>
    ${itemsHtml}
    <div class="sep"></div>
    ${
      params.generalNotes
        ? `
          <div class="section">Notas del pedido</div>
          <div style="font-size:${modFont};font-weight:700;word-break:break-word;">${escapeHtml(
            params.generalNotes
          )}</div>
          <div class="sep"></div>
        `
        : ""
    }
    ${
      showTotal
        ? `<div class="row total"><span>TOTAL COBRAR:</span><span>${escapeHtml(
            money(params.totalAmount)
          )}</span></div>`
        : ""
    }
  `;
}

export function printComandaBrowser(params: BrowserComandaParams): boolean {
  const html = buildComandaBrowserHtml(params);
  return openThermalPrintWindow(
    `Comanda ${params.orderLabel}`,
    html,
    params.paperWidth ?? "80mm"
  );
}

export interface BrowserReceiptOptionsParams {
  restaurantName: string;
  nit?: string;
  address?: string;
  phone?: string;
  taxRegime?: string;
  posResolution?: string;
  slogan?: string;
  footerMessage?: string;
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
}

export function buildReceiptOptionsBrowserHtml(
  opts: BrowserReceiptOptionsParams
): string {
  const subtotal = opts.items.reduce(
    (sum, i) => sum + Number(i.quantity || 0) * Number(i.unit_price || 0),
    0
  );
  const discount = Math.max(0, Math.min(subtotal, Number(opts.discountAmount || 0)));
  const netSubtotal = Math.max(0, subtotal - discount);
  const tip =
    opts.tipPercentage > 0 ? Math.round(netSubtotal * (opts.tipPercentage / 100)) : 0;
  const total = netSubtotal + tip;

  const itemsHtml = opts.items
    .map(
      (item) => `
      <div class="row">
        <span>${escapeHtml(item.quantity)}x ${escapeHtml(item.name)}</span>
        <span class="bold">${escapeHtml(money(item.quantity * item.unit_price))}</span>
      </div>`
    )
    .join("");

  const splitsHtml =
    opts.paymentSplits && opts.paymentSplits.length > 1
      ? opts.paymentSplits
          .map(
            (s) =>
              `<div class="row-sm"><span>• ${escapeHtml(s.method)}</span><span>${escapeHtml(
                money(s.amount)
              )}</span></div>`
          )
          .join("")
      : "";

  const footerLines = (opts.footerMessage || "")
    .replace(/\\n/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((line) => `<div class="center sub">${escapeHtml(line)}</div>`)
    .join("");

  return `
    <div class="center">
      <div class="title">${escapeHtml((opts.restaurantName || "COMPROBANTE").toUpperCase())}</div>
      ${opts.nit ? `<div class="sub">NIT: ${escapeHtml(opts.nit)}</div>` : ""}
      ${opts.taxRegime ? `<div class="sub">${escapeHtml(opts.taxRegime)}</div>` : ""}
      ${opts.address ? `<div class="sub">Dir: ${escapeHtml(opts.address)}</div>` : ""}
      ${opts.phone ? `<div class="sub">Tel: ${escapeHtml(opts.phone)}</div>` : ""}
      ${opts.posResolution ? `<div class="sub">${escapeHtml(opts.posResolution)}</div>` : ""}
      <div class="sub bold" style="margin-top:4px;">${
        opts.isPaidReceipt
          ? `Recibo de Venta #${escapeHtml(opts.orderNumber)}`
          : `Control de Mesa / Pre-cuenta #${escapeHtml(opts.orderNumber)}`
      }</div>
    </div>
    <div class="sep"></div>
    ${
      opts.isPaidReceipt
        ? opts.clientName
          ? `<div class="row"><span>Cliente:</span><span>${escapeHtml(opts.clientName)}</span></div>`
          : ""
        : `<div class="row"><span>Mesa:</span><span class="bold">${escapeHtml(opts.tableName)}</span></div>`
    }
    <div class="row"><span>Fecha:</span><span>${escapeHtml(
      format(new Date(), "dd/MM/yyyy HH:mm")
    )}</span></div>
    <div class="row"><span>Atendió:</span><span>${escapeHtml(opts.waiterName)}</span></div>
    ${
      opts.paymentMethod
        ? `<div class="row"><span>Pago:</span><span class="bold">${escapeHtml(
            opts.paymentMethod
          )}</span></div>`
        : ""
    }
    <div class="sep"></div>
    <div class="section">Detalle</div>
    ${itemsHtml}
    <div class="sep"></div>
    <div class="row"><span>Subtotal:</span><span>${escapeHtml(money(subtotal))}</span></div>
    ${
      discount > 0
        ? `<div class="row"><span>Descuento${
            opts.discountLabel ? ` (${escapeHtml(opts.discountLabel)})` : ""
          }:</span><span>-${escapeHtml(money(discount))}</span></div>`
        : ""
    }
    ${
      tip > 0
        ? `<div class="row"><span>Propina (${escapeHtml(
            opts.tipPercentage
          )}%):</span><span>${escapeHtml(money(tip))}</span></div>`
        : ""
    }
    <div class="row total"><span>TOTAL:</span><span>${escapeHtml(money(total))}</span></div>
    ${splitsHtml}
    ${
      opts.cashReceived !== undefined && opts.cashReceived > 0
        ? `
          <div class="row"><span>Recibido:</span><span>${escapeHtml(money(opts.cashReceived))}</span></div>
          <div class="row bold"><span>Cambio:</span><span>${escapeHtml(
            money(Math.max(0, opts.changeAmount ?? opts.cashReceived - total))
          )}</span></div>
        `
        : ""
    }
    <div class="sep"></div>
    ${opts.slogan ? `<div class="center sub bold">${escapeHtml(opts.slogan)}</div>` : ""}
    ${footerLines}
    ${
      !opts.isPaidReceipt
        ? `<div class="center sub" style="margin-top:4px;">DOCUMENTO NO VALIDO COMO FACTURA</div>`
        : ""
    }
  `;
}

export function printReceiptOptionsBrowser(
  opts: BrowserReceiptOptionsParams
): boolean {
  const html = buildReceiptOptionsBrowserHtml(opts);
  return openThermalPrintWindow(
    opts.isPaidReceipt ? `Venta #${opts.orderNumber}` : `Pre-cuenta #${opts.orderNumber}`,
    html,
    opts.paperWidth ?? "80mm"
  );
}

export function printCashRegisterSummary(params: {
  register: CashRegisterRecord;
  breakdown: CashRegisterBreakdown;
  cashierName?: string;
  businessName?: string;
  paperWidth?: PrinterPaperWidth;
}): boolean {
  const { register, breakdown, cashierName, businessName } = params;
  const headerName = (businessName || "ARQUEO DE CAJA").toUpperCase();
  const transferDetails = breakdown.paymentsByMethod
    .filter((m) => m.category === "transferencia")
    .map(
      (m) =>
        `<div class="row-sm"><span>${escapeHtml(m.method)} (${escapeHtml(m.count)})</span><span>${escapeHtml(
          money(m.total)
        )}</span></div>`
    )
    .join("");

  const html = `
    <div class="center">
      <div class="title">${escapeHtml(headerName)}</div>
      <div class="sub">Resumen de Arqueo #${escapeHtml(register.id.slice(0, 8))}</div>
    </div>
    <div class="sep"></div>
    <div class="row"><span>Apertura:</span><span>${escapeHtml(
      format(new Date(register.opened_at), "dd/MM/yyyy HH:mm")
    )}</span></div>
    <div class="row"><span>Cierre:</span><span>${escapeHtml(
      register.closed_at ? format(new Date(register.closed_at), "dd/MM/yyyy HH:mm") : "Abierta"
    )}</span></div>
    ${cashierName ? `<div class="row"><span>Cajero:</span><span>${escapeHtml(cashierName)}</span></div>` : ""}
    <div class="row"><span>Estado:</span><span>${escapeHtml(
      register.status === "open" ? "Abierta" : "Cerrada"
    )}</span></div>
    <div class="sep"></div>
    <div class="section">Efectivo en Gaveta</div>
    <div class="row"><span>Base Inicial:</span><span>${escapeHtml(money(breakdown.startAmount))}</span></div>
    <div class="row"><span>(+) Ventas Efectivo:</span><span>${escapeHtml(money(breakdown.cashSales))}</span></div>
    ${
      breakdown.creditPaymentCash > 0
        ? `<div class="row"><span>(+) Abonos Crédito (Efec.):</span><span>${escapeHtml(
            money(breakdown.creditPaymentCash)
          )}</span></div>`
        : ""
    }
    <div class="row"><span>(-) Egresos Efectivo:</span><span>-${escapeHtml(money(breakdown.cashExpenses))}</span></div>
    <div class="row bold"><span>Esperado en Gaveta:</span><span>${escapeHtml(money(breakdown.expectedCashInDrawer))}</span></div>
    <div class="sep"></div>
    <div class="section">Otros Medios (Fuera de Gaveta)</div>
    <div class="row"><span>Transferencias:</span><span>${escapeHtml(money(breakdown.totalTransfersReceived))}</span></div>
    ${transferDetails}
    ${
      breakdown.creditPaymentTransfer > 0
        ? `<div class="row-sm"><span>↳ Incluye abonos crédito</span><span>${escapeHtml(
            money(breakdown.creditPaymentTransfer)
          )}</span></div>`
        : ""
    }
    <div class="row"><span>Crédito / Fiado:</span><span>${escapeHtml(money(breakdown.creditSales))}</span></div>
    <div class="row bold"><span>Total Vendido Turno:</span><span>${escapeHtml(money(breakdown.totalSales))}</span></div>
    <div class="sep"></div>
    <div class="section">Conteo Físico</div>
    <div class="row"><span>Efectivo Contado:</span><span>${escapeHtml(
      register.end_amount !== null ? money(register.end_amount) : "Pendiente"
    )}</span></div>
    <div class="row total"><span>Diferencia:</span><span>${escapeHtml(
      register.status === "closed" ? money(register.difference ?? 0) : "—"
    )}</span></div>
    <div class="sep"></div>
    <div class="center sub">Impreso: ${escapeHtml(format(new Date(), "dd/MM/yyyy HH:mm"))}</div>
  `;

  return openThermalPrintWindow(
    `Arqueo ${register.id.slice(0, 8)}`,
    html,
    params.paperWidth ?? "80mm"
  );
}
