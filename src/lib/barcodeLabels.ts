/**
 * Generador EAN-13 interno (prefijo GS1 200) y renderizador vectorial Code 128B
 * 100% compatible con lectores láser 1D/2D USB y Bluetooth, sin dependencias externas.
 */

// Tabla oficial ISO/IEC 15417 Code 128 (códigos 0..106: patrones de anchos barra/espacio)
const CODE128_PATTERNS: string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
  "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
  "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
  "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
  "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
  "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
  "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
  "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
  "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412",
  "211214", "211232", "2331112",
];

function computeEan13CheckDigit(first12Digits: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(first12Digits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Genera un código EAN-13 interno válido (prefijo GS1 200 de uso interno en tienda).
 */
export function generateInternalEan13(seed?: number): string {
  const baseNumber =
    seed !== undefined
      ? Math.abs(Math.floor(seed)) % 1_000_000_000
      : Math.floor(Math.random() * 1_000_000_000);
  const body = String(baseNumber).padStart(9, "0");
  const first12 = `200${body}`;
  const check = computeEan13CheckDigit(first12);
  return `${first12}${check}`;
}

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  const expected = computeEan13CheckDigit(code.slice(0, 12));
  return Number(code[12]) === expected;
}

/**
 * Renderiza un código de barras Code 128B como SVG nítido, escaneable por pistolas láser.
 * Soporta dígitos y caracteres ASCII imprimibles (32..126), ideal para EAN-13 o SKU.
 */
export function renderCode128BSvg(
  rawValue: string,
  options: { height?: number; barWidth?: number } = {}
): string {
  const height = options.height ?? 44;
  const barWidth = options.barWidth ?? 1.5;

  const clean = String(rawValue || "")
    .trim()
    .replace(/[^\x20-\x7E]/g, "");
  if (!clean) return "";

  const startCode = 104; // Start B
  const stopCode = 106; // Stop
  const codes: number[] = [startCode];
  let checksum = startCode;

  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i) - 32;
    codes.push(code);
    checksum += code * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(stopCode);

  const quietModules = 10;
  let x = quietModules;
  const rects: string[] = [];

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) continue;
    for (let i = 0; i < pattern.length; i++) {
      const width = Number(pattern[i]);
      const isBar = i % 2 === 0;
      if (isBar) {
        rects.push(
          `<rect x="${(x * barWidth).toFixed(2)}" y="0" width="${(width * barWidth).toFixed(
            2
          )}" height="${height}" fill="#000" />`
        );
      }
      x += width;
    }
  }

  const totalWidth = (x + quietModules) * barWidth;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth.toFixed(
    2
  )} ${height}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges">${rects.join(
    ""
  )}</svg>`;
}

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type BarcodeLabelFormat =
  | "thermal_50x25"
  | "thermal_32x25"
  | "thermal_58mm"
  | "thermal_80mm"
  | "sheet_a4";

export interface BarcodeLabelPreferences {
  format: BarcodeLabelFormat;
  showBusinessName: boolean;
  showPrice: boolean;
  showSku: boolean;
}

export const DEFAULT_BARCODE_LABEL_PREFS: BarcodeLabelPreferences = {
  format: "thermal_50x25",
  showBusinessName: true,
  showPrice: true,
  showSku: false,
};

export function getBarcodeLabelPrefsKey(tenantId?: string | null): string {
  return tenantId ? `muvendi_barcode_label_prefs_${tenantId}` : "muvendi_barcode_label_prefs";
}

export function loadBarcodeLabelPreferences(tenantId?: string | null): BarcodeLabelPreferences {
  if (typeof window === "undefined") return DEFAULT_BARCODE_LABEL_PREFS;
  try {
    const raw = window.localStorage.getItem(getBarcodeLabelPrefsKey(tenantId));
    if (!raw) return DEFAULT_BARCODE_LABEL_PREFS;
    const parsed = JSON.parse(raw) as Partial<BarcodeLabelPreferences>;
    const validFormats: BarcodeLabelFormat[] = [
      "thermal_50x25",
      "thermal_32x25",
      "thermal_58mm",
      "thermal_80mm",
      "sheet_a4",
    ];
    return {
      format:
        parsed.format && validFormats.includes(parsed.format)
          ? parsed.format
          : DEFAULT_BARCODE_LABEL_PREFS.format,
      showBusinessName:
        typeof parsed.showBusinessName === "boolean"
          ? parsed.showBusinessName
          : DEFAULT_BARCODE_LABEL_PREFS.showBusinessName,
      showPrice:
        typeof parsed.showPrice === "boolean"
          ? parsed.showPrice
          : DEFAULT_BARCODE_LABEL_PREFS.showPrice,
      showSku:
        typeof parsed.showSku === "boolean"
          ? parsed.showSku
          : DEFAULT_BARCODE_LABEL_PREFS.showSku,
    };
  } catch {
    return DEFAULT_BARCODE_LABEL_PREFS;
  }
}

export function saveBarcodeLabelPreferences(
  tenantId: string | null | undefined,
  prefs: BarcodeLabelPreferences
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getBarcodeLabelPrefsKey(tenantId), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export interface BarcodeLabelPrintParams {
  businessName: string;
  productName: string;
  code: string;
  price: number;
  sku?: string | null;
  quantity: number;
  format: BarcodeLabelFormat;
  showBusinessName?: boolean;
  showPrice?: boolean;
  showSku?: boolean;
}

export function buildBarcodeLabelsHtml(params: BarcodeLabelPrintParams): string {
  const qty = Math.max(1, Math.min(200, Math.round(params.quantity || 1)));
  const showBusinessName = params.showBusinessName ?? true;
  const showPrice = params.showPrice ?? true;
  const showSku = params.showSku ?? false;

  const is50x25 = params.format === "thermal_50x25";
  const is32x25 = params.format === "thermal_32x25";
  const is58mm = params.format === "thermal_58mm";
  const is80mm = params.format === "thermal_80mm";
  const isRoll = is58mm || is80mm;
  const isSticker = is50x25 || is32x25;

  const extraHeaderLines = (showBusinessName ? 1 : 0) + (showPrice ? 1 : 0);

  // Altura del bloque de barras en milímetros garantizando que jamás se monte el texto
  const barcodeHeightMm = is32x25
    ? extraHeaderLines === 2
      ? 7.2
      : extraHeaderLines === 1
      ? 9.2
      : 11.5
    : is50x25
    ? extraHeaderLines === 2
      ? 7.8
      : extraHeaderLines === 1
      ? 10.2
      : 12.5
    : is58mm
    ? 10
    : is80mm
    ? 12
    : 12;

  const svg = renderCode128BSvg(params.code, {
    height: 44,
    barWidth: 1.5,
  });

  const priceText = `$${Math.round(Number(params.price || 0)).toLocaleString("es-CO")}`;
  const codeFooter =
    showSku && params.sku && params.sku.trim() && params.sku.trim() !== params.code.trim()
      ? `${params.code} · ${params.sku.trim()}`
      : params.code;

  const labelMarkup = `
    <div class="label">
      ${showBusinessName ? `<div class="biz">${escapeHtml(params.businessName)}</div>` : ""}
      <div class="prod">${escapeHtml(params.productName)}</div>
      ${showPrice ? `<div class="price">${escapeHtml(priceText)}</div>` : ""}
      <div class="barcode">${svg}</div>
      <div class="code">${escapeHtml(codeFooter)}</div>
    </div>
  `;

  const labels = Array.from({ length: qty }, () => labelMarkup).join("");

  const pageSizeCss = is50x25
    ? "50mm 25mm"
    : is32x25
    ? "32mm 25mm"
    : is58mm
    ? "58mm auto"
    : is80mm
    ? "80mm auto"
    : "A4 portrait";

  const pageMarginCss = isSticker ? "0" : is58mm ? "1.5mm" : is80mm ? "2mm" : "8mm";

  const labelBoxCss = is50x25
    ? "width: 50mm; height: 25mm; padding: 1.2mm 2mm; page-break-after: always; break-after: page;"
    : is32x25
    ? "width: 32mm; height: 25mm; padding: 1mm 1.5mm; page-break-after: always; break-after: page;"
    : is58mm
    ? "width: 48mm; margin: 0 auto 2.5mm auto; padding: 2mm 1.5mm; border-bottom: 1px dashed #999; break-inside: avoid;"
    : is80mm
    ? "width: 74mm; margin: 0 auto 3mm auto; padding: 2.5mm 3mm; border-bottom: 1px dashed #999; break-inside: avoid;"
    : "border: 1px dashed #ccc; border-radius: 3px; padding: 3mm; break-inside: avoid; height: 34mm;";

  const bizFontPt = is32x25 ? "5.5pt" : is50x25 ? "6pt" : is58mm ? "6.5pt" : "7.5pt";
  const prodFontPt = is32x25 ? "6.2pt" : is50x25 ? "6.8pt" : is58mm ? "7.5pt" : "8.5pt";
  const priceFontPt = is32x25 ? "7.5pt" : is50x25 ? "8.5pt" : is58mm ? "9pt" : "10pt";
  const codeFontPt = is32x25 ? "5.5pt" : is50x25 ? "6pt" : is58mm ? "6.5pt" : "7.5pt";

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Etiquetas - ${escapeHtml(params.productName)}</title>
  <style>
    @page {
      size: ${pageSizeCss};
      margin: ${pageMarginCss};
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      font-family: Arial, Helvetica, sans-serif;
      color: #000;
      background: #fff;
      width: 100%;
    }
    .grid {
      ${
        isSticker || isRoll
          ? "display: block;"
          : "display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm;"
      }
    }
    .label {
      ${labelBoxCss}
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: ${isSticker ? "0.5mm" : "1mm"};
      text-align: center;
      overflow: hidden;
    }
    .label:last-child {
      page-break-after: auto;
      break-after: auto;
      ${isRoll ? "border-bottom: none;" : ""}
    }
    .biz {
      flex-shrink: 0;
      font-size: ${bizFontPt};
      line-height: 1.15;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: #222;
      width: 100%;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .prod {
      flex-shrink: 0;
      font-size: ${prodFontPt};
      line-height: 1.15;
      font-weight: 700;
      width: 100%;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .price {
      flex-shrink: 0;
      font-size: ${priceFontPt};
      line-height: 1.1;
      font-weight: 800;
    }
    .barcode {
      flex-shrink: 0;
      width: 100%;
      max-width: ${is32x25 ? "29mm" : is50x25 ? "45mm" : is58mm ? "44mm" : "60mm"};
      height: ${barcodeHeightMm}mm;
      display: flex;
      align-items: center;
      justify-content: center;
      line-height: 0;
    }
    .barcode svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .code {
      flex-shrink: 0;
      font-family: 'Courier New', monospace;
      font-size: ${codeFontPt};
      line-height: 1.1;
      font-weight: 700;
      letter-spacing: 0.4px;
      width: 100%;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    @media print {
      .label { ${isSticker ? "border: none;" : ""} }
    }
  </style>
</head>
<body>
  <div class="grid">${labels}</div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 150);
    };
  </script>
</body>
</html>`;
}

export function printBarcodeLabels(params: BarcodeLabelPrintParams): boolean {
  const win = window.open("", "_blank", "width=760,height=640");
  if (!win) return false;
  win.document.open();
  win.document.write(buildBarcodeLabelsHtml(params));
  win.document.close();
  return true;
}
