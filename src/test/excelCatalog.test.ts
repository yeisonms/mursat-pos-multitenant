import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import {
  buildMasterTemplateWorkbook,
  parseMasterWorkbook,
  normalizeSupplyCategory,
  normalizeSupplyUnit,
  normalizeRecipeScope,
  parseExcelNumber,
  parseExcelBoolean,
} from "@/lib/excelCatalog";

describe("Excel Master Catalog engine", () => {
  it("normalizes Spanish human inputs for units, categories, scopes, numbers, and booleans", () => {
    expect(normalizeSupplyUnit("gramos")).toBe("g");
    expect(normalizeSupplyUnit("Unidades")).toBe("und");
    expect(normalizeSupplyUnit("litros")).toBe("l");
    expect(normalizeSupplyUnit("bolas")).toBe("bola");

    expect(normalizeSupplyCategory("Frutas")).toBe("fruta");
    expect(normalizeSupplyCategory("Empaques desechables")).toBe("empaque");
    expect(normalizeSupplyCategory("Salsas y Toppings")).toBe("topping");

    expect(normalizeRecipeScope("Para llevar")).toBe("llevar_domicilio");
    expect(normalizeRecipeScope("Todos los canales")).toBe("all");
    expect(normalizeRecipeScope("Solo Mesa")).toBe("mesa");

    expect(parseExcelNumber("$12.000")).toBe(12000);
    expect(parseExcelNumber("1.250,50")).toBe(1250.5);
    expect(parseExcelBoolean("SÍ")).toBe(true);
    expect(parseExcelBoolean("No")).toBe(false);
  });

  it("performs a clean binary XLSX round-trip on the 5-sheet Master Template", () => {
    const templateWb = buildMasterTemplateWorkbook();
    expect(templateWb.SheetNames).toEqual([
      "1_Insumos",
      "2_Modificadores",
      "3_Productos",
      "4_Recetas",
      "Guia",
    ]);

    const binary = XLSX.write(templateWb, { type: "array", bookType: "xlsx" });
    const reloadedWb = XLSX.read(binary, { type: "array" });
    const parsed = parseMasterWorkbook(reloadedWb);

    expect(parsed.warnings).toEqual([]);
    expect(parsed.supplies).toHaveLength(8);
    expect(parsed.modifiers).toHaveLength(3);
    expect(parsed.products).toHaveLength(2);
    expect(parsed.recipes).toHaveLength(6);

    const vaso = parsed.supplies.find((s) => s.sku === "EMP-01");
    expect(vaso).toMatchObject({
      name: "Vaso Ensalada 12oz",
      category: "empaque",
      unit: "und",
      initial_stock: 200,
      min_stock: 40,
      unit_cost: 350,
      is_active: true,
    });

    const fresaMod = parsed.modifiers.find((m) => m.option_name === "Fresa");
    expect(fresaMod).toMatchObject({
      group_name: "Sabor de Helado",
      supply_ref: "Helado Fresa",
      supply_qty: 90,
    });

    const cono = parsed.products.find((p) => p.name === "Cono 1 Bola");
    expect(cono?.modifier_groups).toEqual(["Sabor de Helado", "Toppings Adicionales"]);
  });

  it("parses a single-sheet custom supplies workbook with Spanish headers", () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      {
        Nombre: "Leche Condensada",
        Categoría: "Lácteos",
        "Unidad de Medida": "mililitros",
        Stock: "3.500",
        Mínimo: 500,
        Costo: "$15",
        Activo: "Sí",
      },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "Hoja1");

    const parsed = parseMasterWorkbook(wb);
    expect(parsed.supplies).toHaveLength(1);
    expect(parsed.supplies[0]).toMatchObject({
      name: "Leche Condensada",
      category: "lacteo",
      unit: "ml",
      initial_stock: 3500,
      min_stock: 500,
      unit_cost: 15,
      is_active: true,
    });
  });
});
