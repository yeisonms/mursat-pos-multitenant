import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { BRAND, BRAND_FILE_SLUG } from "@/config/brand";
import type {
  SupplyCategory,
  SupplyUnit,
  RecipeOrderTypeScope,
  ProductInventoryMode,
} from "@/types/database";

// ============================================================================
// Tipos de filas parseadas del Excel Maestro
// ============================================================================

export interface ParsedSupplyRow {
  rowNumber: number;
  sku: string | null;
  name: string;
  category: SupplyCategory;
  unit: SupplyUnit;
  initial_stock: number;
  min_stock: number;
  unit_cost: number;
  is_active: boolean;
}

export interface ParsedModifierRow {
  rowNumber: number;
  group_name: string;
  public_name: string | null;
  price_logic: "sum" | "max" | "average";
  min_selection: number;
  max_selection: number;
  option_name: string;
  price_extra: number;
  supply_ref: string | null; // Nombre o SKU del insumo opcional
  supply_qty: number;
}

export interface ParsedProductRow {
  rowNumber: number;
  sku: string | null;
  barcode: string | null;
  name: string;
  category_name: string;
  description: string | null;
  price: number;
  cost: number;
  inventory_mode: ProductInventoryMode;
  initial_stock: number;
  min_stock: number;
  modifier_groups: string[];
  track_inventory: boolean;
  is_available: boolean;
  is_visible_online: boolean;
  is_favorite: boolean;
  is_tax_included: boolean;
}

export interface ParsedRecipeRow {
  rowNumber: number;
  product_name: string;
  supply_ref: string; // Nombre o SKU del insumo
  quantity_per_unit: number;
  waste_percentage: number;
  applies_to_order_type: RecipeOrderTypeScope;
  notes: string | null;
}

export interface ParsedWorkbookResult {
  supplies: ParsedSupplyRow[];
  modifiers: ParsedModifierRow[];
  products: ParsedProductRow[];
  recipes: ParsedRecipeRow[];
  detectedSheets: string[];
  warnings: string[];
}

export type ExistingSupplyMode = "skip" | "update_meta" | "add_purchase";

export interface MasterImportSummary {
  suppliesCreated: number;
  suppliesUpdated: number;
  suppliesRestocked: number;
  suppliesSkipped: number;
  modifierGroupsCreated: number;
  modifierOptionsCreated: number;
  modifierRecipesLinked: number;
  categoriesCreated: number;
  productsCreated: number;
  productsSkipped: number;
  recipesLinked: number;
  errors: string[];
}

// ============================================================================
// Normalizadores seguros para textos escritos por humanos en Excel
// ============================================================================

export function normalizeTextKey(val: unknown): string {
  return String(val ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function parseExcelBoolean(val: unknown, defaultValue = true): boolean {
  if (val === undefined || val === null || String(val).trim() === "") {
    return defaultValue;
  }
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  const s = normalizeTextKey(val);
  if (["si", "s", "yes", "y", "true", "verdadero", "1", "activo"].includes(s)) {
    return true;
  }
  if (["no", "n", "false", "falso", "0", "inactivo"].includes(s)) {
    return false;
  }
  return defaultValue;
}

export function parseExcelNumber(val: unknown, defaultValue = 0): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : defaultValue;
  if (val === undefined || val === null) return defaultValue;
  let s = String(val).trim();
  if (!s) return defaultValue;
  // Eliminar símbolos de moneda y espacios
  s = s.replace(/[$\s]/g, "");
  // Si viene en formato latino "12.000,50" o "1.500"
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d+,\d+$/.test(s)) {
    s = s.replace(",", ".");
  } else {
    s = s.replace(/,/g, "");
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : defaultValue;
}

export function normalizeSupplyCategory(val: unknown): SupplyCategory {
  const s = normalizeTextKey(val);
  if (!s) return "insumo";
  if (s.includes("helad") || s.includes("gelato") || s.includes("nieve")) return "helado";
  if (s.includes("frut")) return "fruta";
  if (s.includes("empaq") || s.includes("desech") || s.includes("cono") || s.includes("vaso")) {
    return "empaque";
  }
  if (s.includes("topp") || s.includes("salsa") || s.includes("adicion") || s.includes("jarabe")) {
    return "topping";
  }
  if (s.includes("lact") || s.includes("crema") || s.includes("leche") || s.includes("queso")) {
    return "lacteo";
  }
  if (s.includes("bebid") || s.includes("jugo") || s.includes("agua")) return "bebida";
  if (s.includes("insumo") || s.includes("materia") || s.includes("general")) return "insumo";
  return "otro";
}

export function normalizeSupplyUnit(val: unknown): SupplyUnit {
  const s = normalizeTextKey(val);
  if (!s) return "und";
  if (["und", "u", "un", "uni", "unidad", "unidades", "pza", "pieza", "piezas"].includes(s)) {
    return "und";
  }
  if (["g", "gr", "grs", "gramo", "gramos"].includes(s)) return "g";
  if (["kg", "kilo", "kilos", "kilogramo", "kilogramos"].includes(s)) return "kg";
  if (["ml", "mililitro", "mililitros", "cc"].includes(s)) return "ml";
  if (["l", "lt", "lts", "litro", "litros"].includes(s)) return "l";
  if (["oz", "onza", "onzas"].includes(s)) return "oz";
  if (["bola", "bolas", "scoop", "scoops"].includes(s)) return "bola";
  if (["porcion", "porciones", "racion"].includes(s)) return "porcion";
  return "und";
}

export function normalizePriceLogic(val: unknown): "sum" | "max" | "average" {
  const s = normalizeTextKey(val);
  if (s === "max" || s.includes("maxim")) return "max";
  if (s === "average" || s.includes("promed")) return "average";
  return "sum";
}

export function normalizeRecipeScope(val: unknown): RecipeOrderTypeScope {
  const s = normalizeTextKey(val);
  if (!s || s === "all" || s.includes("todo")) return "all";
  if (
    s === "llevar_domicilio" ||
    (s.includes("llevar") && s.includes("domic")) ||
    s === "para llevar" ||
    s === "llevar"
  ) {
    return "llevar_domicilio";
  }
  if (s === "mesa" || s.includes("solo mesa")) return "mesa";
  if (s === "domicilio" || s.includes("solo domic")) return "domicilio";
  if (s === "recoger" || s.includes("mostrador") || s.includes("retiro")) return "recoger";
  return "all";
}

function getNormalizedRowMap(rawRow: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawRow)) {
    const clean = normalizeTextKey(k).replace(/\*/g, "").replace(/\s+/g, "_");
    out[clean] = v;
  }
  return out;
}

function pickField(row: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      return v;
    }
  }
  return "";
}

function readSheetObjects(
  ws: XLSX.WorkSheet,
  headerKeywords: string[]
): { rows: Record<string, unknown>[]; headerRowIndex: number } {
  const matrix: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
  let headerRowIndex = 0;

  for (let i = 0; i < Math.min(15, matrix.length); i++) {
    const row = matrix[i] || [];
    const normalizedCells = row.map((c) => normalizeTextKey(c));
    const matches = headerKeywords.some((kw) =>
      normalizedCells.some((cell) => cell.includes(kw) && !cell.includes("plantilla"))
    );
    if (matches) {
      headerRowIndex = i;
      break;
    }
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    range: headerRowIndex,
    defval: "",
  });

  return { rows, headerRowIndex };
}

// ============================================================================
// Parser y Validador del Workbook (.xlsx / .csv)
// ============================================================================

export function parseMasterWorkbook(workbook: XLSX.WorkBook): ParsedWorkbookResult {
  const supplies: ParsedSupplyRow[] = [];
  const modifiers: ParsedModifierRow[] = [];
  const products: ParsedProductRow[] = [];
  const recipes: ParsedRecipeRow[] = [];
  const detectedSheets: string[] = [];
  const warnings: string[] = [];

  const sheetNames = workbook.SheetNames;

  // Buscar hojas por nombre flexible
  const findSheet = (patterns: string[]): string | undefined =>
    sheetNames.find((name) => {
      const n = normalizeTextKey(name);
      if (n.includes("guia") || n.includes("instruc")) return false;
      return patterns.some((p) => n.includes(p));
    });

  let suppliesSheet = findSheet(["insumo", "inventar", "supply", "empaq"]);
  const modifiersSheet = findSheet(["modificad", "sabor", "topping"]);
  const productsSheet = findSheet(["producto", "menu", "catalog"]);
  const recipesSheet = findSheet(["receta", "escandallo"]);

  // Si es un archivo de 1 sola hoja sin nombre reconocido, inferir por columnas
  if (
    !suppliesSheet &&
    !modifiersSheet &&
    !productsSheet &&
    !recipesSheet &&
    sheetNames.length > 0
  ) {
    const firstWs = workbook.Sheets[sheetNames[0]];
    const firstMatrix: unknown[][] = XLSX.utils.sheet_to_json(firstWs, { header: 1 });
    const headerText = (firstMatrix.slice(0, 5).flat() || [])
      .map((c) => normalizeTextKey(c))
      .join(" ");
    if (headerText.includes("stock") || headerText.includes("unidad")) {
      suppliesSheet = sheetNames[0];
    }
  }

  // 1. Parsear Insumos
  if (suppliesSheet) {
    detectedSheets.push(suppliesSheet);
    const { rows, headerRowIndex } = readSheetObjects(workbook.Sheets[suppliesSheet], [
      "nombre",
      "insumo",
      "sku",
    ]);
    rows.forEach((raw, idx) => {
      const r = getNormalizedRowMap(raw);
      const name = String(pickField(r, ["nombre", "insumo", "name"])).trim();
      if (!name) return;

      const skuRaw = String(pickField(r, ["sku", "codigo"])).trim();
      const categoryRaw = pickField(r, ["categoria", "category"]);
      const unitRaw = pickField(r, ["unidad", "unidad_de_medida", "unidad_medida", "unit"]);
      const stockInitRaw = pickField(r, [
        "stock_inicial",
        "stock_actual",
        "cantidad_entrada",
        "stock",
        "current_stock",
      ]);
      const minStockRaw = pickField(r, ["stock_minimo", "minimo", "min_stock"]);
      const unitCostRaw = pickField(r, ["costo_unitario", "costo", "unit_cost"]);
      const activeRaw = pickField(r, ["activo", "is_active", "estado"]);

      supplies.push({
        rowNumber: headerRowIndex + idx + 2,
        sku: skuRaw || null,
        name,
        category: normalizeSupplyCategory(categoryRaw),
        unit: normalizeSupplyUnit(unitRaw),
        initial_stock: Math.max(0, parseExcelNumber(stockInitRaw, 0)),
        min_stock: Math.max(0, parseExcelNumber(minStockRaw, 0)),
        unit_cost: Math.max(0, parseExcelNumber(unitCostRaw, 0)),
        is_active: parseExcelBoolean(activeRaw, true),
      });
    });
  }

  // 2. Parsear Modificadores
  if (modifiersSheet) {
    detectedSheets.push(modifiersSheet);
    const { rows, headerRowIndex } = readSheetObjects(workbook.Sheets[modifiersSheet], [
      "grupo",
      "opcion",
    ]);
    rows.forEach((raw, idx) => {
      const r = getNormalizedRowMap(raw);
      const groupName = String(pickField(r, ["grupo", "grupo_modificador", "group"])).trim();
      const optionName = String(pickField(r, ["opcion", "option", "sabor"])).trim();
      if (!groupName || !optionName) return;

      const publicName = String(pickField(r, ["nombre_publico", "public_name"])).trim();
      const priceLogic = normalizePriceLogic(
        pickField(r, ["logica_precio", "price_logic", "logica"])
      );
      const minSel = Math.max(0, Math.round(parseExcelNumber(pickField(r, ["min_seleccion", "min", "cant_minima"]), 0)));
      const maxSel = Math.max(1, Math.round(parseExcelNumber(pickField(r, ["max_seleccion", "max", "cant_maxima"]), 1)));
      const priceExtra = Math.max(0, parseExcelNumber(pickField(r, ["precio_extra", "precio", "price_extra"]), 0));
      const supplyRef = String(
        pickField(r, ["insumo_descuenta", "insumo", "supply"])
      ).trim();
      const supplyQty = Math.max(
        0,
        parseExcelNumber(pickField(r, ["cantidad_insumo", "cantidad", "quantity"]), 0)
      );

      modifiers.push({
        rowNumber: headerRowIndex + idx + 2,
        group_name: groupName,
        public_name: publicName || null,
        price_logic: priceLogic,
        min_selection: minSel,
        max_selection: Math.max(minSel, maxSel),
        option_name: optionName,
        price_extra: priceExtra,
        supply_ref: supplyRef || null,
        supply_qty: supplyQty,
      });
    });
  }

  // 3. Parsear Productos
  if (productsSheet) {
    detectedSheets.push(productsSheet);
    const { rows, headerRowIndex } = readSheetObjects(workbook.Sheets[productsSheet], [
      "nombre",
      "producto",
      "precio",
    ]);
    rows.forEach((raw, idx) => {
      const r = getNormalizedRowMap(raw);
      const name = String(pickField(r, ["nombre", "producto", "name"])).trim();
      if (!name) return;

      const rawSku = pickField(r, ["sku", "codigo", "referencia", "code"]);
      const sku = rawSku !== undefined && rawSku !== null ? String(rawSku).trim() || null : null;

      const rawBarcode = pickField(r, [
        "codigo_barras",
        "codigo_de_barras",
        "barcode",
        "ean",
        "ean13",
      ]);
      const barcode =
        rawBarcode !== undefined && rawBarcode !== null
          ? typeof rawBarcode === "number"
            ? Math.trunc(rawBarcode).toString()
            : String(rawBarcode).trim() || null
          : null;

      const categoryName = String(
        pickField(r, ["categoria", "category"]) || "General"
      ).trim();
      const description = String(
        pickField(r, ["descripcion", "description"])
      ).trim();
      const price = Math.max(0, parseExcelNumber(pickField(r, ["precio", "precio_venta", "price"]), 0));
      const cost = Math.max(0, parseExcelNumber(pickField(r, ["costo", "precio_compra", "cost"]), 0));

      const rawMode = normalizeTextKey(
        pickField(r, ["modo_inventario", "tipo_inventario", "inventory_mode"])
      );
      const trackInventory = parseExcelBoolean(
        pickField(r, ["descuenta_inventario", "track_inventory"]),
        true
      );
      const initialStock = Math.max(
        0,
        parseExcelNumber(pickField(r, ["stock_inicial", "stock_actual", "stock", "initial_stock"]), 0)
      );
      const minStock = Math.max(
        0,
        parseExcelNumber(pickField(r, ["stock_minimo", "min_stock", "minimo"]), 0)
      );

      let inventoryMode: ProductInventoryMode = "recipe";
      if (!trackInventory || ["ninguno", "none", "no", "sin_control"].includes(rawMode)) {
        inventoryMode = "none";
      } else if (
        ["directo", "direct", "retail", "unidad", "stock_directo"].includes(rawMode) ||
        (!rawMode && (barcode || initialStock > 0))
      ) {
        inventoryMode = "direct";
      }

      const modGroupsRaw = String(
        pickField(r, ["grupos_modificadores", "modificadores", "modifier_groups"])
      ).trim();
      const modifierGroups = modGroupsRaw
        ? modGroupsRaw
            .split(/[,;|]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      if (price <= 0) {
        warnings.push(
          `Hoja "${productsSheet}" fila ${headerRowIndex + idx + 2}: "${name}" tiene precio 0.`
        );
      }

      products.push({
        rowNumber: headerRowIndex + idx + 2,
        sku,
        barcode,
        name,
        category_name: categoryName,
        description: description || null,
        price,
        cost,
        inventory_mode: inventoryMode,
        initial_stock: initialStock,
        min_stock: minStock,
        modifier_groups: modifierGroups,
        track_inventory: trackInventory,
        is_available: parseExcelBoolean(
          pickField(r, ["disponible", "activo", "activo_(si_/_no)", "is_available"]),
          true
        ),
        is_visible_online: parseExcelBoolean(
          pickField(r, ["visible_online", "tienda_online", "is_visible_online"]),
          true
        ),
        is_favorite: parseExcelBoolean(
          pickField(r, ["favorito", "favorito_(si_/_no)", "is_favorite"]),
          false
        ),
        is_tax_included: parseExcelBoolean(
          pickField(r, ["iva_incluido", "iva_incluido_(si_/_no)", "iva", "is_tax_included"]),
          true
        ),
      });
    });
  }

  // 4. Parsear Recetas
  if (recipesSheet) {
    detectedSheets.push(recipesSheet);
    const { rows, headerRowIndex } = readSheetObjects(workbook.Sheets[recipesSheet], [
      "producto",
      "insumo",
    ]);
    rows.forEach((raw, idx) => {
      const r = getNormalizedRowMap(raw);
      const productName = String(pickField(r, ["producto", "product"])).trim();
      const supplyRef = String(pickField(r, ["insumo", "supply"])).trim();
      const qty = parseExcelNumber(pickField(r, ["cantidad", "quantity", "cantidad_requerida"]), 0);
      if (!productName || !supplyRef) return;

      if (qty <= 0) {
        warnings.push(
          `Hoja "${recipesSheet}" fila ${headerRowIndex + idx + 2}: cantidad debe ser mayor a 0 (${productName} -> ${supplyRef}).`
        );
        return;
      }

      const waste = Math.min(
        99,
        Math.max(0, parseExcelNumber(pickField(r, ["merma_porcentaje", "merma", "waste_percentage"]), 0))
      );
      const scope = normalizeRecipeScope(pickField(r, ["canal", "aplica_a", "applies_to_order_type"]));
      const notes = String(pickField(r, ["notas", "notes"])).trim();

      recipes.push({
        rowNumber: headerRowIndex + idx + 2,
        product_name: productName,
        supply_ref: supplyRef,
        quantity_per_unit: qty,
        waste_percentage: waste,
        applies_to_order_type: scope,
        notes: notes || null,
      });
    });
  }

  if (detectedSheets.length === 0) {
    warnings.push(
      'No se reconocieron hojas válidas. Usa los nombres "1_Insumos", "2_Modificadores", "3_Productos" o "4_Recetas" (o descarga la plantilla base).'
    );
  }

  return { supplies, modifiers, products, recipes, detectedSheets, warnings };
}

// ============================================================================
// Generación de Plantilla Base y Exportación del Catálogo Actual (.xlsx)
// ============================================================================

function buildGuideSheet(
  mode: "gastronomia" | "retail" = "gastronomia",
  businessName?: string | null
): XLSX.WorkSheet {
  const brandTitle = (businessName || BRAND.productName).trim().toUpperCase();
  const guideRows =
    mode === "retail"
      ? [
          [`GUÍA DE CARGA MAESTRA RETAIL — ${brandTitle}`],
          [""],
          ["Hoja principal:", "Completa 3_Productos con SKU, Código de Barras, Precio, Costo y Stock Inicial."],
          ["Nota sobre duplicados:", "Puedes volver a subir el mismo archivo tras editarlo; los nombres, SKUs o códigos de barras existentes no se duplican."],
          [""],
          ["VALORES PERMITIDOS EN 3_Productos"],
          ["SKU / Codigo_Barras", "Código EAN-13, UPC o referencia interna para escaneo instantáneo con lector láser en Caja Rápida."],
          ["Modo_Inventario", "directo (descuenta Stock_Inicial 1 a 1 al vender y registra Kardex) | ninguno (venta libre sin stock)."],
          ["Precio* / Costo", "Precio de venta al público y costo unitario de compra (para calcular margen y Rentabilidad P&G)."],
          ["Stock_Inicial / Stock_Minimo", "Unidades iniciales en tienda y umbral mínimo para disparar alertas de reposición."],
          ["SI / NO", "Aplica para Descuenta_Inventario, Disponible, Visible_Online, Favorito, IVA_Incluido."],
        ]
      : [
          [`GUÍA DE CARGA MAESTRA — ${brandTitle}`],
          [""],
          ["Orden de llenado recomendado:", "1_Insumos -> 2_Modificadores -> 3_Productos -> 4_Recetas"],
          ["Nota sobre duplicados:", "Puedes volver a subir el mismo archivo tras editarlo; los nombres/SKUs existentes no se duplican."],
          [""],
          ["VALORES PERMITIDOS EN 1_Insumos"],
          ["Categoria", "helado | fruta | empaque | topping | lacteo | bebida | insumo | otro"],
          ["Unidad", "und | g | kg | ml | l | oz | bola | porcion  (también acepta 'unidades', 'gramos', 'litros')"],
          ["Stock_Inicial", "Número positivo. Si el insumo ya existe, puedes elegir en el importador si se omite o se suma como Compra/Entrada."],
          ["Activo", "SI | NO"],
          [""],
          ["VALORES PERMITIDOS EN 2_Modificadores"],
          ["Logica_Precio", "sum (Suma) | max (Máximo) | average (Promedio)"],
          ["Insumo_Descuenta", "Opcional. Nombre exacto o SKU de un insumo en 1_Insumos para descontar stock al elegir esta opción."],
          [""],
          ["VALORES PERMITIDOS EN 3_Productos"],
          ["SKU / Codigo_Barras", "Opcional en restaurante; recomendado en Retail (cosméticos, fiestas, bebidas) para pistola lectora."],
          ["Modo_Inventario", "receta (descuenta insumos de 4_Recetas) | directo (descuenta Stock_Inicial 1 a 1 del producto) | ninguno"],
          ["Grupos_Modificadores", "Opcional. Nombres de grupos de 2_Modificadores separados por coma."],
          ["SI / NO", "Aplica para Descuenta_Inventario, Disponible, Visible_Online, Favorito, IVA_Incluido."],
          [""],
          ["VALORES PERMITIDOS EN 4_Recetas"],
          ["Canal", "all (Todos) | mesa (Solo Mesa) | llevar_domicilio (Llevar y Domicilio) | recoger (Solo Mostrador) | domicilio (Solo Domicilio)"],
          ["Merma_Porcentaje", "Opcional (0 a 99). Ej: 5 suma un 5% de merma técnica por porción."],
        ];
  const ws = XLSX.utils.aoa_to_sheet(guideRows);
  ws["!cols"] = [{ wch: 28 }, { wch: 95 }];
  return ws;
}

export interface MasterTemplateOptions {
  mode?: "gastronomia" | "retail";
  businessName?: string | null;
  businessSlug?: string | null;
}

export function buildMasterTemplateWorkbook(
  options: MasterTemplateOptions = {}
): XLSX.WorkBook {
  const mode = options.mode ?? "gastronomia";
  const wb = XLSX.utils.book_new();

  if (mode === "retail") {
    const retailProducts = [
      {
        SKU: "RET-001",
        Codigo_Barras: "7702004003508",
        "Nombre*": "Labial Mate Larga Duración",
        "Categoria*": "Maquillaje",
        Descripcion: "Ejemplo retail con código de barras y stock directo 1 a 1",
        "Precio*": 25000,
        Costo: 11500,
        Modo_Inventario: "directo",
        Stock_Inicial: 24,
        Stock_Minimo: 5,
        Grupos_Modificadores: "",
        Descuenta_Inventario: "SI",
        Disponible: "SI",
        Visible_Online: "SI",
        Favorito: "SI",
        IVA_Incluido: "SI",
      },
      {
        SKU: "RET-002",
        Codigo_Barras: "7701234567890",
        "Nombre*": "Set Globos Metalizados x12",
        "Categoria*": "Decoración y Fiestas",
        Descripcion: "Paquete surtido para decoración",
        "Precio*": 18000,
        Costo: 7200,
        Modo_Inventario: "directo",
        Stock_Inicial: 40,
        Stock_Minimo: 8,
        Grupos_Modificadores: "",
        Descuenta_Inventario: "SI",
        Disponible: "SI",
        Visible_Online: "SI",
        Favorito: "NO",
        IVA_Incluido: "SI",
      },
    ];
    const wsRetail = XLSX.utils.json_to_sheet(retailProducts);
    wsRetail["!cols"] = [
      { wch: 14 },
      { wch: 18 },
      { wch: 30 },
      { wch: 22 },
      { wch: 38 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
      { wch: 22 },
      { wch: 20 },
      { wch: 12 },
      { wch: 14 },
      { wch: 12 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, wsRetail, "3_Productos");
    XLSX.utils.book_append_sheet(wb, buildGuideSheet("retail", options.businessName), "Guia");
    return wb;
  }

  // 1_Insumos
  const suppliesData = [
    {
      SKU: "EMP-01",
      "Nombre*": "Vaso Ensalada 12oz",
      Categoria: "empaque",
      Unidad: "und",
      Stock_Inicial: 200,
      Stock_Minimo: 40,
      Costo_Unitario: 350,
      Activo: "SI",
    },
    {
      SKU: "EMP-02",
      "Nombre*": "Servilletas",
      Categoria: "empaque",
      Unidad: "und",
      Stock_Inicial: 1000,
      Stock_Minimo: 200,
      Costo_Unitario: 25,
      Activo: "SI",
    },
    {
      SKU: "EMP-03",
      "Nombre*": "Cuchara Desechable",
      Categoria: "empaque",
      Unidad: "und",
      Stock_Inicial: 500,
      Stock_Minimo: 100,
      Costo_Unitario: 60,
      Activo: "SI",
    },
    {
      SKU: "EMP-04",
      "Nombre*": "Cono Waffle",
      Categoria: "empaque",
      Unidad: "und",
      Stock_Inicial: 150,
      Stock_Minimo: 30,
      Costo_Unitario: 400,
      Activo: "SI",
    },
    {
      SKU: "FRU-01",
      "Nombre*": "Mezcla Fruta Picada",
      Categoria: "fruta",
      Unidad: "g",
      Stock_Inicial: 10000,
      Stock_Minimo: 2000,
      Costo_Unitario: 12,
      Activo: "SI",
    },
    {
      SKU: "HEL-01",
      "Nombre*": "Helado Fresa",
      Categoria: "helado",
      Unidad: "g",
      Stock_Inicial: 5000,
      Stock_Minimo: 1000,
      Costo_Unitario: 18,
      Activo: "SI",
    },
    {
      SKU: "HEL-02",
      "Nombre*": "Helado Vainilla",
      Categoria: "helado",
      Unidad: "g",
      Stock_Inicial: 5000,
      Stock_Minimo: 1000,
      Costo_Unitario: 16,
      Activo: "SI",
    },
    {
      SKU: "TOP-01",
      "Nombre*": "Chispas de Chocolate",
      Categoria: "topping",
      Unidad: "g",
      Stock_Inicial: 2000,
      Stock_Minimo: 300,
      Costo_Unitario: 28,
      Activo: "SI",
    },
  ];
  const wsSupplies = XLSX.utils.json_to_sheet(suppliesData);
  wsSupplies["!cols"] = [
    { wch: 12 },
    { wch: 28 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 15 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSupplies, "1_Insumos");

  // 2_Modificadores
  const modifiersData = [
    {
      "Grupo*": "Sabor de Helado",
      Nombre_Publico: "Elige tu sabor",
      Logica_Precio: "sum",
      Min_Seleccion: 1,
      Max_Seleccion: 1,
      "Opcion*": "Fresa",
      Precio_Extra: 0,
      Insumo_Descuenta: "Helado Fresa",
      Cantidad_Insumo: 90,
    },
    {
      "Grupo*": "Sabor de Helado",
      Nombre_Publico: "Elige tu sabor",
      Logica_Precio: "sum",
      Min_Seleccion: 1,
      Max_Seleccion: 1,
      "Opcion*": "Vainilla",
      Precio_Extra: 0,
      Insumo_Descuenta: "Helado Vainilla",
      Cantidad_Insumo: 90,
    },
    {
      "Grupo*": "Toppings Adicionales",
      Nombre_Publico: "Agrega toppings",
      Logica_Precio: "sum",
      Min_Seleccion: 0,
      Max_Seleccion: 3,
      "Opcion*": "Chispas de Chocolate",
      Precio_Extra: 2000,
      Insumo_Descuenta: "Chispas de Chocolate",
      Cantidad_Insumo: 20,
    },
  ];
  const wsMods = XLSX.utils.json_to_sheet(modifiersData);
  wsMods["!cols"] = [
    { wch: 22 },
    { wch: 20 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 22 },
    { wch: 14 },
    { wch: 24 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMods, "2_Modificadores");

  // 3_Productos
  const productsData = [
    {
      SKU: "FRU-ENS-01",
      Codigo_Barras: "",
      "Nombre*": "Ensalada de Frutas Clásica",
      "Categoria*": "Frutería",
      Descripcion: "Fruta fresca picada con crema y queso",
      "Precio*": 12000,
      Costo: 3460,
      Modo_Inventario: "receta",
      Stock_Inicial: 0,
      Stock_Minimo: 0,
      Grupos_Modificadores: "Toppings Adicionales",
      Descuenta_Inventario: "SI",
      Disponible: "SI",
      Visible_Online: "SI",
      Favorito: "SI",
      IVA_Incluido: "SI",
    },
    {
      SKU: "HEL-CON-01",
      Codigo_Barras: "",
      "Nombre*": "Cono 1 Bola",
      "Categoria*": "Helados Artesanales",
      Descripcion: "Cono waffle crocante con 1 bola a elección",
      "Precio*": 6500,
      Costo: 2020,
      Modo_Inventario: "receta",
      Stock_Inicial: 0,
      Stock_Minimo: 0,
      Grupos_Modificadores: "Sabor de Helado, Toppings Adicionales",
      Descuenta_Inventario: "SI",
      Disponible: "SI",
      Visible_Online: "SI",
      Favorito: "SI",
      IVA_Incluido: "SI",
    },
  ];
  const wsProducts = XLSX.utils.json_to_sheet(productsData);
  wsProducts["!cols"] = [
    { wch: 28 },
    { wch: 20 },
    { wch: 36 },
    { wch: 12 },
    { wch: 12 },
    { wch: 34 },
    { wch: 20 },
    { wch: 12 },
    { wch: 15 },
    { wch: 12 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProducts, "3_Productos");

  // 4_Recetas
  const recipesData = [
    {
      "Producto*": "Ensalada de Frutas Clásica",
      "Insumo*": "Vaso Ensalada 12oz",
      "Cantidad*": 1,
      Merma_Porcentaje: 0,
      Canal: "llevar_domicilio",
      Notas: "Solo para llevar o domicilio",
    },
    {
      "Producto*": "Ensalada de Frutas Clásica",
      "Insumo*": "Cuchara Desechable",
      "Cantidad*": 1,
      Merma_Porcentaje: 0,
      Canal: "llevar_domicilio",
      Notas: "",
    },
    {
      "Producto*": "Ensalada de Frutas Clásica",
      "Insumo*": "Servilletas",
      "Cantidad*": 2,
      Merma_Porcentaje: 0,
      Canal: "all",
      Notas: "",
    },
    {
      "Producto*": "Ensalada de Frutas Clásica",
      "Insumo*": "Mezcla Fruta Picada",
      "Cantidad*": 250,
      Merma_Porcentaje: 0,
      Canal: "all",
      Notas: "250 gramos por porción",
    },
    {
      "Producto*": "Cono 1 Bola",
      "Insumo*": "Cono Waffle",
      "Cantidad*": 1,
      Merma_Porcentaje: 0,
      Canal: "all",
      Notas: "El sabor descuenta desde 2_Modificadores",
    },
    {
      "Producto*": "Cono 1 Bola",
      "Insumo*": "Servilletas",
      "Cantidad*": 1,
      Merma_Porcentaje: 0,
      Canal: "all",
      Notas: "",
    },
  ];
  const wsRecipes = XLSX.utils.json_to_sheet(recipesData);
  wsRecipes["!cols"] = [
    { wch: 28 },
    { wch: 24 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRecipes, "4_Recetas");

  XLSX.utils.book_append_sheet(wb, buildGuideSheet("gastronomia", options.businessName), "Guia");

  return wb;
}

export function downloadMasterTemplateExcel(
  options: MasterTemplateOptions = {}
): void {
  const wb = buildMasterTemplateWorkbook(options);
  const slug = (options.businessSlug || options.businessName || BRAND_FILE_SLUG)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_");
  const prefix = options.mode === "retail" ? "plantilla_retail" : "plantilla_maestra";
  XLSX.writeFile(wb, `${prefix}_${slug}.xlsx`);
}

export async function exportCurrentCatalogExcel(mode: "full" | "supplies_only" = "full"): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const wb = XLSX.utils.book_new();

  // 1. Insumos
  const { data: supplies, error: supErr } = await supabase
    .from("supply_items")
    .select("*")
    .order("name", { ascending: true });
  if (supErr) throw supErr;

  const supplyMapById = new Map((supplies || []).map((s: any) => [s.id, s]));

  const suppliesRows = (supplies || []).map((s: any) => ({
    SKU: s.sku || "",
    "Nombre*": s.name,
    Categoria: s.category,
    Unidad: s.unit,
    Stock_Inicial: Number(s.current_stock || 0),
    Stock_Minimo: Number(s.min_stock || 0),
    Costo_Unitario: Number(s.unit_cost || 0),
    Activo: s.is_active ? "SI" : "NO",
  }));

  const wsSupplies = XLSX.utils.json_to_sheet(
    suppliesRows.length > 0
      ? suppliesRows
      : [
          {
            SKU: "",
            "Nombre*": "",
            Categoria: "empaque",
            Unidad: "und",
            Stock_Inicial: 0,
            Stock_Minimo: 0,
            Costo_Unitario: 0,
            Activo: "SI",
          },
        ]
  );
  wsSupplies["!cols"] = [
    { wch: 12 },
    { wch: 28 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 15 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSupplies, "1_Insumos");

  if (mode === "full") {
    const [
      { data: groups },
      { data: options },
      { data: modRecipes },
      { data: categories },
      { data: products },
      { data: prodMods },
      { data: prodRecipes },
    ] = await Promise.all([
      supabase.from("modifier_groups").select("*").order("name"),
      supabase.from("modifier_options").select("*").order("name"),
      supabase.from("modifier_option_recipes").select("*"),
      supabase.from("categories").select("*").order("sort_order"),
      supabase.from("products").select("*").order("name"),
      supabase.from("product_modifiers").select("*"),
      supabase.from("product_recipes").select("*"),
    ]);

    const groupMapById = new Map((groups || []).map((g: any) => [g.id, g]));
    const catMapById = new Map((categories || []).map((c: any) => [c.id, c]));
    const prodMapById = new Map((products || []).map((p: any) => [p.id, p]));

    // 2. Modificadores
    const modRows: Record<string, unknown>[] = [];
    for (const opt of options || []) {
      const grp = groupMapById.get(opt.group_id);
      if (!grp) continue;
      const linked = (modRecipes || []).filter((mr: any) => mr.modifier_option_id === opt.id);
      if (linked.length === 0) {
        modRows.push({
          "Grupo*": grp.name,
          Nombre_Publico: grp.public_name || "",
          Logica_Precio: grp.price_logic,
          Min_Seleccion: grp.min_selection,
          Max_Seleccion: grp.max_selection,
          "Opcion*": opt.name,
          Precio_Extra: Number(opt.price_extra || 0),
          Insumo_Descuenta: "",
          Cantidad_Insumo: "",
        });
      } else {
        for (const mr of linked) {
          const sup = supplyMapById.get(mr.supply_item_id);
          modRows.push({
            "Grupo*": grp.name,
            Nombre_Publico: grp.public_name || "",
            Logica_Precio: grp.price_logic,
            Min_Seleccion: grp.min_selection,
            Max_Seleccion: grp.max_selection,
            "Opcion*": opt.name,
            Precio_Extra: Number(opt.price_extra || 0),
            Insumo_Descuenta: sup?.name || "",
            Cantidad_Insumo: Number(mr.quantity_per_selection || 0),
          });
        }
      }
    }
    const wsMods = XLSX.utils.json_to_sheet(
      modRows.length > 0
        ? modRows
        : [
            {
              "Grupo*": "",
              Nombre_Publico: "",
              Logica_Precio: "sum",
              Min_Seleccion: 0,
              Max_Seleccion: 1,
              "Opcion*": "",
              Precio_Extra: 0,
              Insumo_Descuenta: "",
              Cantidad_Insumo: "",
            },
          ]
    );
    XLSX.utils.book_append_sheet(wb, wsMods, "2_Modificadores");

    // 3. Productos
    const productRows = (products || []).map((p: any) => {
      const cat = catMapById.get(p.category_id);
      const assignedGroups = (prodMods || [])
        .filter((pm: any) => pm.product_id === p.id)
        .map((pm: any) => groupMapById.get(pm.group_id)?.name)
        .filter(Boolean)
        .join(", ");

      return {
        SKU: p.sku || "",
        Codigo_Barras: p.barcode || "",
        "Nombre*": p.name,
        "Categoria*": cat?.name || "General",
        Descripcion: p.description || "",
        "Precio*": Number(p.price || 0),
        Costo: Number(p.cost || 0),
        Modo_Inventario:
          p.inventory_mode === "direct"
            ? "directo"
            : p.inventory_mode === "none"
            ? "ninguno"
            : "receta",
        Stock_Inicial: Number(p.stock_quantity || 0),
        Stock_Minimo: Number(p.min_stock || 0),
        Grupos_Modificadores: assignedGroups,
        Descuenta_Inventario: p.track_inventory === false ? "NO" : "SI",
        Disponible: p.is_available ? "SI" : "NO",
        Visible_Online: p.is_visible_online === false ? "NO" : "SI",
        Favorito: p.is_favorite ? "SI" : "NO",
        IVA_Incluido: p.is_tax_included ? "SI" : "NO",
      };
    });
    const wsProds = XLSX.utils.json_to_sheet(
      productRows.length > 0
        ? productRows
        : [
            {
              SKU: "",
              Codigo_Barras: "",
              "Nombre*": "",
              "Categoria*": "",
              Descripcion: "",
              "Precio*": 0,
              Costo: 0,
              Modo_Inventario: "directo",
              Stock_Inicial: 0,
              Stock_Minimo: 0,
              Grupos_Modificadores: "",
              Descuenta_Inventario: "SI",
              Disponible: "SI",
              Visible_Online: "SI",
              Favorito: "NO",
              IVA_Incluido: "SI",
            },
          ]
    );
    XLSX.utils.book_append_sheet(wb, wsProds, "3_Productos");

    // 4. Recetas
    const recipeRows = (prodRecipes || [])
      .map((r: any) => {
        const prod = prodMapById.get(r.product_id);
        const sup = supplyMapById.get(r.supply_item_id);
        if (!prod || !sup) return null;
        return {
          "Producto*": prod.name,
          "Insumo*": sup.name,
          "Cantidad*": Number(r.quantity_per_unit || 0),
          Merma_Porcentaje: Number(r.waste_percentage || 0),
          Canal: r.applies_to_order_type || "all",
          Notas: r.notes || "",
        };
      })
      .filter(Boolean) as Record<string, unknown>[];

    const wsRecipes = XLSX.utils.json_to_sheet(
      recipeRows.length > 0
        ? recipeRows
        : [
            {
              "Producto*": "",
              "Insumo*": "",
              "Cantidad*": 0,
              Merma_Porcentaje: 0,
              Canal: "all",
              Notas: "",
            },
          ]
    );
    XLSX.utils.book_append_sheet(wb, wsRecipes, "4_Recetas");
  }

  XLSX.utils.book_append_sheet(wb, buildGuideSheet(), "Guia");

  const filename =
    mode === "full"
      ? `catalogo_completo_${BRAND_FILE_SLUG}_${today}.xlsx`
      : `insumos_${BRAND_FILE_SLUG}_${today}.xlsx`;
  XLSX.writeFile(wb, filename);
}

// ============================================================================
// Ejecutor secuencial de importación contra Supabase
// ============================================================================

export async function executeMasterImport(
  parsed: ParsedWorkbookResult,
  options: {
    existingSupplyMode: ExistingSupplyMode;
    onProgress?: (percent: number, stageLabel: string) => void;
  }
): Promise<MasterImportSummary> {
  const summary: MasterImportSummary = {
    suppliesCreated: 0,
    suppliesUpdated: 0,
    suppliesRestocked: 0,
    suppliesSkipped: 0,
    modifierGroupsCreated: 0,
    modifierOptionsCreated: 0,
    modifierRecipesLinked: 0,
    categoriesCreated: 0,
    productsCreated: 0,
    productsSkipped: 0,
    recipesLinked: 0,
    errors: [],
  };

  const totalOps = Math.max(
    1,
    parsed.supplies.length +
      parsed.modifiers.length +
      parsed.products.length +
      parsed.recipes.length
  );
  let doneOps = 0;
  const tick = (label: string) => {
    doneOps++;
    options.onProgress?.(Math.min(100, Math.round((doneOps / totalOps) * 100)), label);
  };

  // Cargar diccionarios actuales de Supabase
  const [
    { data: existingSupplies },
    { data: existingGroups },
    { data: existingOptions },
    { data: existingCategories },
    { data: existingProducts },
  ] = await Promise.all([
    supabase.from("supply_items").select("id, sku, name"),
    supabase.from("modifier_groups").select("id, name"),
    supabase.from("modifier_options").select("id, group_id, name"),
    supabase.from("categories").select("id, name, sort_order"),
    supabase.from("products").select("id, name"),
  ]);

  const supplyByName = new Map<string, string>();
  const supplyBySku = new Map<string, { id: string; name: string }>();
  for (const s of existingSupplies || []) {
    supplyByName.set(normalizeTextKey(s.name), s.id);
    if (s.sku) supplyBySku.set(normalizeTextKey(s.sku), { id: s.id, name: s.name });
  }

  const resolveSupplyId = (ref: string): string | undefined => {
    const key = normalizeTextKey(ref);
    return supplyByName.get(key) || supplyBySku.get(key)?.id;
  };

  // --------------------------------------------------------------------------
  // ETAPA 1: Insumos (supply_items + register_inventory_movement)
  // --------------------------------------------------------------------------
  for (const row of parsed.supplies) {
    const nameKey = normalizeTextKey(row.name);
    const skuKey = row.sku ? normalizeTextKey(row.sku) : null;
    const matchedByNameId = supplyByName.get(nameKey);
    const matchedBySku = skuKey ? supplyBySku.get(skuKey) : undefined;

    // Detectar colisión real de SKU: el SKU pertenece a OTRO insumo con nombre distinto
    if (!matchedByNameId && matchedBySku) {
      summary.errors.push(
        `Insumo fila ${row.rowNumber} ("${row.name}"): el SKU "${row.sku}" ya está asignado a "${matchedBySku.name}". Cambia o deja vacío el SKU para crearlo.`
      );
      tick("Procesando insumos...");
      continue;
    }

    const existingId = matchedByNameId;

    try {
      if (existingId) {
        if (options.existingSupplyMode === "update_meta") {
          const { error } = await supabase
            .from("supply_items")
            .update({
              category: row.category,
              unit: row.unit,
              min_stock: row.min_stock,
              unit_cost: row.unit_cost,
              is_active: row.is_active,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingId);
          if (error) throw error;
          summary.suppliesUpdated++;
        } else if (options.existingSupplyMode === "add_purchase") {
          if (row.initial_stock > 0) {
            const { error } = await supabase.rpc("register_inventory_movement", {
              p_supply_item_id: existingId,
              p_movement_type: "compra_entrada",
              p_quantity: row.initial_stock,
              p_unit_cost: row.unit_cost > 0 ? row.unit_cost : null,
              p_notes: "Entrada masiva desde Excel",
            });
            if (error) throw error;
            summary.suppliesRestocked++;
          } else {
            summary.suppliesSkipped++;
          }
        } else {
          summary.suppliesSkipped++;
        }
      } else {
        const { data: created, error } = await supabase
          .from("supply_items")
          .insert({
            sku: row.sku,
            name: row.name,
            category: row.category,
            unit: row.unit,
            current_stock: 0,
            min_stock: row.min_stock,
            unit_cost: row.unit_cost,
            is_active: row.is_active,
          })
          .select("id")
          .single();
        if (error) throw error;

        supplyByName.set(normalizeTextKey(row.name), created.id);
        if (row.sku) supplyBySku.set(normalizeTextKey(row.sku), { id: created.id, name: row.name });

        if (row.initial_stock > 0) {
          const { error: movErr } = await supabase.rpc("register_inventory_movement", {
            p_supply_item_id: created.id,
            p_movement_type: "inventario_inicial",
            p_quantity: row.initial_stock,
            p_unit_cost: row.unit_cost,
            p_notes: "Inventario inicial desde Excel",
          });
          if (movErr) throw movErr;
        }
        summary.suppliesCreated++;
      }
    } catch (err: any) {
      summary.errors.push(`Insumo fila ${row.rowNumber} ("${row.name}"): ${err.message}`);
    }
    tick("Procesando insumos...");
  }

  // --------------------------------------------------------------------------
  // ETAPA 2: Modificadores (modifier_groups, modifier_options, modifier_option_recipes)
  // --------------------------------------------------------------------------
  const groupByName = new Map<string, string>();
  for (const g of existingGroups || []) {
    groupByName.set(normalizeTextKey(g.name), g.id);
  }
  const optionByGroupAndName = new Map<string, string>();
  for (const o of existingOptions || []) {
    optionByGroupAndName.set(`${o.group_id}::${normalizeTextKey(o.name)}`, o.id);
  }

  for (const row of parsed.modifiers) {
    try {
      const grpKey = normalizeTextKey(row.group_name);
      let groupId = groupByName.get(grpKey);
      if (!groupId) {
        const { data: newGrp, error } = await supabase
          .from("modifier_groups")
          .insert({
            name: row.group_name,
            public_name: row.public_name,
            price_logic: row.price_logic,
            min_selection: row.min_selection,
            max_selection: row.max_selection,
          })
          .select("id")
          .single();
        if (error) throw error;
        groupId = newGrp.id;
        groupByName.set(grpKey, groupId);
        summary.modifierGroupsCreated++;
      }

      const optKey = `${groupId}::${normalizeTextKey(row.option_name)}`;
      let optionId = optionByGroupAndName.get(optKey);
      if (!optionId) {
        const { data: newOpt, error } = await supabase
          .from("modifier_options")
          .insert({
            group_id: groupId,
            name: row.option_name,
            price_extra: row.price_extra,
          })
          .select("id")
          .single();
        if (error) throw error;
        optionId = newOpt.id;
        optionByGroupAndName.set(optKey, optionId);
        summary.modifierOptionsCreated++;
      }

      if (row.supply_ref && row.supply_qty > 0) {
        const supplyId = resolveSupplyId(row.supply_ref);
        if (!supplyId) {
          summary.errors.push(
            `Modificador fila ${row.rowNumber} ("${row.option_name}"): insumo "${row.supply_ref}" no encontrado.`
          );
        } else {
          const { error: recErr } = await supabase
            .from("modifier_option_recipes")
            .upsert(
              {
                modifier_option_id: optionId,
                supply_item_id: supplyId,
                quantity_per_selection: row.supply_qty,
              },
              { onConflict: "modifier_option_id,supply_item_id" }
            );
          if (recErr) throw recErr;
          summary.modifierRecipesLinked++;
        }
      }
    } catch (err: any) {
      summary.errors.push(
        `Modificador fila ${row.rowNumber} ("${row.group_name} / ${row.option_name}"): ${err.message}`
      );
    }
    tick("Procesando modificadores...");
  }

  // --------------------------------------------------------------------------
  // ETAPA 3: Categorías y Productos (categories, products, product_modifiers)
  // --------------------------------------------------------------------------
  const catByName = new Map<string, string>();
  let nextSortOrder = 1;
  for (const c of existingCategories || []) {
    catByName.set(normalizeTextKey(c.name), c.id);
    if ((c.sort_order || 0) >= nextSortOrder) nextSortOrder = (c.sort_order || 0) + 1;
  }

  const productByName = new Map<string, string>();
  for (const p of existingProducts || []) {
    productByName.set(normalizeTextKey(p.name), p.id);
  }

  for (const row of parsed.products) {
    try {
      const prodKey = normalizeTextKey(row.name);
      let productId = productByName.get(prodKey);

      if (productId) {
        if (
          options.existingSupplyMode === "add_purchase" &&
          row.inventory_mode === "direct" &&
          row.initial_stock > 0
        ) {
          const { error: restockErr } = await supabase.rpc(
            "register_product_stock_movement",
            {
              p_product_id: productId,
              p_movement_type: "compra_entrada",
              p_quantity: row.initial_stock,
              p_unit_cost: row.cost > 0 ? row.cost : null,
              p_notes: "Entrada masiva retail desde Excel",
            }
          );
          if (restockErr) throw restockErr;
          summary.suppliesRestocked++;
        } else {
          summary.productsSkipped++;
        }
      } else {
        const catKey = normalizeTextKey(row.category_name);
        let categoryId = catByName.get(catKey);
        if (!categoryId) {
          const { data: newCat, error: catErr } = await supabase
            .from("categories")
            .insert({
              name: row.category_name,
              sort_order: nextSortOrder++,
              is_visible_online: true,
              show_in_app: true,
              show_in_store: true,
              show_in_qr: true,
            })
            .select("id")
            .single();
          if (catErr) throw catErr;
          categoryId = newCat.id;
          catByName.set(catKey, categoryId);
          summary.categoriesCreated++;
        }

        const { data: newProd, error: prodErr } = await supabase
          .from("products")
          .insert({
            sku: row.sku,
            barcode: row.barcode,
            name: row.name,
            description: row.description,
            category_id: categoryId,
            price: row.price,
            cost: row.cost,
            inventory_mode: row.inventory_mode,
            stock_quantity: 0,
            min_stock: row.min_stock,
            track_inventory: row.track_inventory,
            is_available: row.is_available,
            is_visible_online: row.is_visible_online,
            is_favorite: row.is_favorite,
            is_tax_included: row.is_tax_included,
          })
          .select("id")
          .single();
        if (prodErr) throw prodErr;

        productId = newProd.id;
        productByName.set(prodKey, productId);
        summary.productsCreated++;

        if (row.inventory_mode === "direct" && row.initial_stock > 0) {
          const { error: initStockErr } = await supabase.rpc(
            "register_product_stock_movement",
            {
              p_product_id: productId,
              p_movement_type: "inventario_inicial",
              p_quantity: row.initial_stock,
              p_unit_cost: row.cost,
              p_notes: "Inventario inicial retail desde Excel",
            }
          );
          if (initStockErr) throw initStockErr;
        }

        // Asociar grupos modificadores si se indicaron
        if (row.modifier_groups.length > 0) {
          const links = row.modifier_groups
            .map((gName) => groupByName.get(normalizeTextKey(gName)))
            .filter((gId): gId is string => Boolean(gId))
            .map((group_id) => ({ product_id: productId!, group_id }));

          if (links.length > 0) {
            await supabase
              .from("product_modifiers")
              .upsert(links, { onConflict: "product_id,group_id" });
          }
        }
      }
    } catch (err: any) {
      summary.errors.push(`Producto fila ${row.rowNumber} ("${row.name}"): ${err.message}`);
    }
    tick("Procesando productos...");
  }

  // --------------------------------------------------------------------------
  // ETAPA 4: Recetas de Productos (product_recipes)
  // --------------------------------------------------------------------------
  for (const row of parsed.recipes) {
    try {
      const productId = productByName.get(normalizeTextKey(row.product_name));
      if (!productId) {
        summary.errors.push(
          `Receta fila ${row.rowNumber}: producto "${row.product_name}" no encontrado.`
        );
        tick("Procesando recetas...");
        continue;
      }
      const supplyId = resolveSupplyId(row.supply_ref);
      if (!supplyId) {
        summary.errors.push(
          `Receta fila ${row.rowNumber}: insumo "${row.supply_ref}" no encontrado.`
        );
        tick("Procesando recetas...");
        continue;
      }

      const { error } = await supabase.from("product_recipes").upsert(
        {
          product_id: productId,
          supply_item_id: supplyId,
          quantity_per_unit: row.quantity_per_unit,
          waste_percentage: row.waste_percentage,
          applies_to_order_type: row.applies_to_order_type,
          notes: row.notes,
        },
        { onConflict: "product_id,supply_item_id,applies_to_order_type" }
      );
      if (error) throw error;
      summary.recipesLinked++;
    } catch (err: any) {
      summary.errors.push(
        `Receta fila ${row.rowNumber} ("${row.product_name} -> ${row.supply_ref}"): ${err.message}`
      );
    }
    tick("Procesando recetas...");
  }

  options.onProgress?.(100, "Importación finalizada");
  return summary;
}
