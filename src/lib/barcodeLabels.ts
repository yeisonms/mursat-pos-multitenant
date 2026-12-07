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

  // Normalizar caracteres fuera de ASCII imprimible (32..126)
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
  )} ${height}" width="100%" height="${height}" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges">${rects.join(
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

export type BarcodeLabelFormat = "thermal_50x25" | "sheet_a4";

export interface BarcodeLabelPrintParams {
  businessName: string;
  productName: string;
  code: string;
  price: number;
  sku?: string | null;
  quantity: number;
  format: BarcodeLabelFormat;
}

export function buildBarcodeLabelsHtml(params: BarcodeLabelPrintParams): string {
  const qty = Math.max(1, Math.min(200, Math.round(params.quantity || 1)));
  const svg = renderCode128BSvg(params.code, {
    height: params.format === "thermal_50x25" ? 36 : 42,
    barWidth: 1.5,
  });
  const priceText = `$${Math.round(Number(params.price || 0)).toLocaleString("es-CO")}`;
  const isThermal = params.format === "thermal_50x25";

  const labelMarkup = `
    <div class="label">
      <div class="biz">${escapeHtml(params.businessName)}</div>
      <div class="prod">${escapeHtml(params.productName)}</div>
      <div class="price">${escapeHtml(priceText)}</div>
      <div class="barcode">${svg}</div>
      <div class="code">${escapeHtml(params.code)}${
        params.sku && params.sku !== params.code ? ` · ${escapeHtml(params.sku)}` : ""
      }</div>
    </div>
  `;

  const labels = Array.from({ length: qty }, () => labelMarkup).join("");

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Etiquetas - ${escapeHtml(params.productName)}</title>
  <style>
    @page {
      size: ${isThermal ? "50mm 25mm" : "A4 portrait"};
      margin: ${isThermal ? "1mm" : "8mm"};
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      color: #000;
      background: #fff;
    }
    .grid {
      ${
        isThermal
          ? "display: block;"
          : "display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm;"
      }
    }
    .label {
      ${
        isThermal
          ? "width: 48mm; height: 23mm; page-break-after: always; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 1mm;"
          : "border: 1px dashed #ccc; border-radius: 3px; padding: 3mm; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; break-inside: avoid; height: 34mm;"
      }
    }
    .label:last-child { page-break-after: auto; }
    .biz { font-size: ${isThermal ? "6.5pt" : "7.5pt"}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: #333; max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .prod { font-size: ${isThermal ? "7.5pt" : "8.5pt"}; font-weight: 700; max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; margin-top: 0.5mm; }
    .price { font-size: ${isThermal ? "9pt" : "10pt"}; font-weight: 800; margin: 0.5mm 0; }
    .barcode { width: 100%; max-width: ${isThermal ? "44mm" : "56mm"}; line-height: 0; }
    .code { font-family: 'Courier New', monospace; font-size: ${isThermal ? "6.5pt" : "7.5pt"}; font-weight: 700; margin-top: 0.5mm; letter-spacing: 0.5px; }
    @media print {
      .label { ${isThermal ? "border: none;" : "border-color: #ddd;"} }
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
