import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import { useQueryClient } from "@tanstack/react-query";
import {
  FileSpreadsheet,
  Download,
  Upload,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Package,
  Layers,
  UtensilsCrossed,
  ClipboardList,
  BookOpen,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { GuideVideoButton } from "@/components/admin/GuideVideoDialog";
import {
  downloadMasterTemplateExcel,
  exportCurrentCatalogExcel,
  parseMasterWorkbook,
  executeMasterImport,
  type ParsedWorkbookResult,
  type ExistingSupplyMode,
  type MasterImportSummary,
} from "@/lib/excelCatalog";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultFocus?: "supplies" | "full";
}

export function MasterExcelModal({ open, onOpenChange, defaultFocus = "full" }: Props) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { tenant, hasModule } = useAuth();
  const usesRecipes = hasModule("usa_recetas_insumos");
  const isRetailMode = !usesRecipes && (hasModule("usa_stock_directo") || hasModule("usa_codigo_barras"));
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [exportingMode, setExportingMode] = useState<"full" | "supplies_only" | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedWorkbookResult | null>(null);
  const [existingSupplyMode, setExistingSupplyMode] = useState<ExistingSupplyMode>("skip");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageLabel, setStageLabel] = useState("");
  const [summary, setSummary] = useState<MasterImportSummary | null>(null);

  const resetFileState = () => {
    setFile(null);
    setParsed(null);
    setSummary(null);
    setProgress(0);
    setStageLabel("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = (nextOpen: boolean) => {
    if (importing) return;
    if (!nextOpen) {
      resetFileState();
    }
    onOpenChange(nextOpen);
  };

  const handleDownloadTemplate = () => {
    try {
      downloadMasterTemplateExcel({
        mode: isRetailMode ? "retail" : "gastronomia",
        businessName: tenant?.name,
        businessSlug: tenant?.slug,
      });
      toast({
        title: "Plantilla descargada",
        description: isRetailMode
          ? "Completa la hoja 3_Productos con SKU, Código de Barras, Precio, Costo y Stock Inicial."
          : "Completa las hojas 1_Insumos, 2_Modificadores, 3_Productos y 4_Recetas (o solo las que necesites).",
      });
    } catch (err: any) {
      toast({
        title: "Error al generar plantilla",
        description: err?.message,
        variant: "destructive",
      });
    }
  };

  const handleExport = async (mode: "full" | "supplies_only") => {
    setExportingMode(mode);
    try {
      await exportCurrentCatalogExcel(mode);
      toast({
        title: mode === "full" ? "Catálogo completo exportado" : "Insumos exportados",
        description: "Archivo Excel generado con los datos actuales del sistema.",
      });
    } catch (err: any) {
      toast({
        title: "Error al exportar",
        description: err?.message || "No se pudo leer la base de datos.",
        variant: "destructive",
      });
    } finally {
      setExportingMode(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    setSummary(null);
    setFile(selected);

    try {
      const buffer = await selected.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const result = parseMasterWorkbook(workbook);
      setParsed(result);
    } catch (err: any) {
      setParsed(null);
      toast({
        title: "No se pudo leer el archivo",
        description: err?.message || "Asegúrate de subir un archivo .xlsx, .xls o .csv válido.",
        variant: "destructive",
      });
    }
  };

  const totalDetectedRows = parsed
    ? parsed.supplies.length +
      parsed.modifiers.length +
      parsed.products.length +
      parsed.recipes.length
    : 0;

  const handleConfirmImport = async () => {
    if (!parsed || totalDetectedRows === 0) return;

    setImporting(true);
    setProgress(0);
    setStageLabel("Iniciando importación...");
    setSummary(null);

    try {
      const result = await executeMasterImport(parsed, {
        existingSupplyMode,
        onProgress: (pct, label) => {
          setProgress(pct);
          setStageLabel(label);
        },
      });

      setSummary(result);

      // Refrescar todas las vistas relacionadas
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["supply_items"] }),
        qc.invalidateQueries({ queryKey: ["inventory_movements"] }),
        qc.invalidateQueries({ queryKey: ["modifier_groups"] }),
        qc.invalidateQueries({ queryKey: ["modifier_options"] }),
        qc.invalidateQueries({ queryKey: ["modifier_option_recipes"] }),
        qc.invalidateQueries({ queryKey: ["product_recipes"] }),
        qc.invalidateQueries({ queryKey: ["categories"] }),
        qc.invalidateQueries({ queryKey: ["products"] }),
      ]);

      toast({
        title: "Importación Excel completada",
        description: `Insumos +${result.suppliesCreated} · Productos +${result.productsCreated} · Recetas +${result.recipesLinked}`,
      });
    } catch (err: any) {
      toast({
        title: "Error durante la importación",
        description: err?.message || "Ocurrió un fallo inesperado.",
        variant: "destructive",
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-2xl max-h-[92vh] flex flex-col rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-headline text-xl text-primary">
            <FileSpreadsheet className="h-5 w-5" />
            Carga y Exportación Maestra en Excel
          </DialogTitle>
          <DialogDescription>
            {isRetailMode
              ? "Carga masivamente o respalda tu catálogo Retail en Excel (.xlsx): productos, SKU, códigos de barras, costos y stock inicial."
              : defaultFocus === "supplies"
              ? "Descarga la plantilla base, exporta tu inventario o importa insumos, modificadores, productos y recetas en lote."
              : "Monta o respalda todo tu comercio desde un solo archivo Excel (.xlsx): insumos, modificadores, productos y recetas."}
          </DialogDescription>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <GuideVideoButton
              topicId="excel-maestro"
              label="Ver video: cómo llenar el Excel"
              className="rounded-xl text-xs border-primary/35 text-primary hover:bg-primary/5"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                handleClose(false);
                navigate("/admin/guia?tab=excel");
              }}
              className="rounded-xl text-xs gap-1.5 text-muted-foreground hover:text-primary"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Ver diccionario de columnas
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto overflow-x-hidden space-y-5 py-1 pr-1">
          {/* Paso 1: Descargar plantilla / Exportar */}
          <div className="rounded-xl border border-border/70 bg-secondary/30 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              1. Plantilla base y exportación actual
            </p>
            <div className={`grid grid-cols-1 ${usesRecipes ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-2.5`}>
              <Button
                type="button"
                variant="outline"
                onClick={handleDownloadTemplate}
                className="h-auto w-full min-w-0 whitespace-normal py-3 px-3.5 flex flex-col items-start justify-start gap-1.5 rounded-xl bg-card border-primary/30 hover:bg-primary/5 text-left"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  {isRetailMode ? "Plantilla Retail" : "Plantilla Maestra"}
                </span>
                <span className="text-[11px] text-muted-foreground font-normal leading-snug break-words">
                  {isRetailMode
                    ? "Ejemplos con SKU, Código de Barras y stock directo"
                    : "5 hojas con insumos, modificadores, productos y recetas"}
                </span>
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={exportingMode !== null}
                onClick={() => handleExport("full")}
                className="h-auto w-full min-w-0 whitespace-normal py-3 px-3.5 flex flex-col items-start justify-start gap-1.5 rounded-xl bg-card hover:bg-secondary/60 text-left"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  {exportingMode === "full" ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5 shrink-0 text-primary" />
                  )}
                  Exportar Catálogo
                </span>
                <span className="text-[11px] text-muted-foreground font-normal leading-snug break-words">
                  {isRetailMode
                    ? "Respaldo de productos, SKU, precios y stock actual"
                    : "Insumos, modificadores, productos y recetas actuales"}
                </span>
              </Button>

              {usesRecipes && (
              <Button
                type="button"
                variant="outline"
                disabled={exportingMode !== null}
                onClick={() => handleExport("supplies_only")}
                className="h-auto w-full min-w-0 whitespace-normal py-3 px-3.5 flex flex-col items-start justify-start gap-1.5 rounded-xl bg-card hover:bg-secondary/60 text-left"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  {exportingMode === "supplies_only" ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5 shrink-0 text-primary" />
                  )}
                  Exportar Insumos
                </span>
                <span className="text-[11px] text-muted-foreground font-normal leading-snug break-words">
                  Solo inventario para conteo o carga de compras
                </span>
              </Button>
              )}
            </div>
          </div>

          {/* Paso 2: Subir archivo y vista previa */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              2. Importar archivo Excel (.xlsx, .xls o .csv)
            </p>

            <div
              onClick={() => !importing && fileInputRef.current?.click()}
              className="border-2 border-dashed border-border hover:border-primary/50 rounded-2xl p-6 flex flex-col items-center justify-center bg-background/60 hover:bg-pastel-pink/20 transition-colors cursor-pointer"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                disabled={importing}
                className="hidden"
              />
              <div className="w-11 h-11 rounded-2xl bg-pastel-pink text-primary flex items-center justify-center mb-2.5">
                <Upload className="h-5 w-5" />
              </div>
              {file ? (
                <div className="text-center">
                  <p className="text-sm font-semibold text-foreground">{file.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {(file.size / 1024).toFixed(1)} KB · Haz clic para cambiar de archivo
                  </p>
                </div>
              ) : (
                <div className="text-center">
                  <p className="text-sm font-semibold text-foreground">
                    Haz clic para seleccionar tu Excel
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Detecta automáticamente las hojas 1_Insumos, 2_Modificadores, 3_Productos y 4_Recetas
                  </p>
                </div>
              )}
            </div>

            {/* Vista previa de filas detectadas */}
            {parsed && (
              <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    Vista previa detectada
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {parsed.detectedSheets.map((s) => (
                      <Badge
                        key={s}
                        variant="secondary"
                        className="text-[10px] rounded-full bg-pastel-blush/80 text-pastel-blush-foreground"
                      >
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2.5 rounded-xl bg-secondary/40 flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary shrink-0" />
                    <div>
                      <div className="text-base font-bold leading-none">
                        {parsed.supplies.length}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">Insumos</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-secondary/40 flex items-center gap-2">
                    <Layers className="h-4 w-4 text-primary shrink-0" />
                    <div>
                      <div className="text-base font-bold leading-none">
                        {parsed.modifiers.length}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">Modificadores</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-secondary/40 flex items-center gap-2">
                    <UtensilsCrossed className="h-4 w-4 text-primary shrink-0" />
                    <div>
                      <div className="text-base font-bold leading-none">
                        {parsed.products.length}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">Productos</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-secondary/40 flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-primary shrink-0" />
                    <div>
                      <div className="text-base font-bold leading-none">
                        {parsed.recipes.length}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">Recetas</div>
                    </div>
                  </div>
                </div>

                {parsed.supplies.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <Label className="text-xs font-semibold text-foreground">
                      Si un insumo del Excel ya existe en el sistema:
                    </Label>
                    <Select
                      value={existingSupplyMode}
                      onValueChange={(v) => setExistingSupplyMode(v as ExistingSupplyMode)}
                      disabled={importing}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="skip" className="text-xs">
                          Omitir insumos existentes (solo crear nuevos)
                        </SelectItem>
                        <SelectItem value="update_meta" className="text-xs">
                          Actualizar costo, mínimo y categoría (sin tocar stock actual)
                        </SelectItem>
                        <SelectItem value="add_purchase" className="text-xs">
                          Sumar Stock_Inicial como Compra / Entrada (+) en el Kardex
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {parsed.warnings.length > 0 && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Advertencias ({parsed.warnings.length})
                    </div>
                    <ul className="text-[11px] text-amber-700 list-disc pl-4 space-y-0.5 max-h-24 overflow-y-auto">
                      {parsed.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Progreso */}
            {importing && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{stageLabel}</span>
                  <span className="font-semibold text-foreground">{progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-secondary overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Resumen final tras importar */}
            {summary && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  Importación finalizada
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-xs text-emerald-900">
                  <div>Insumos creados: <strong>{summary.suppliesCreated}</strong></div>
                  <div>Insumos actualizados: <strong>{summary.suppliesUpdated}</strong></div>
                  <div>Entradas por compra: <strong>{summary.suppliesRestocked}</strong></div>
                  <div>Grupos modif. nuevos: <strong>{summary.modifierGroupsCreated}</strong></div>
                  <div>Opciones modif. nuevas: <strong>{summary.modifierOptionsCreated}</strong></div>
                  <div>Recetas de modif.: <strong>{summary.modifierRecipesLinked}</strong></div>
                  <div>Categorías nuevas: <strong>{summary.categoriesCreated}</strong></div>
                  <div>Productos creados: <strong>{summary.productsCreated}</strong></div>
                  <div>Recetas vinculadas: <strong>{summary.recipesLinked}</strong></div>
                </div>
                {summary.errors.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-emerald-200/80 space-y-1">
                    <p className="text-xs font-semibold text-destructive">
                      Filas con error ({summary.errors.length}):
                    </p>
                    <ul className="text-[11px] text-destructive/90 list-disc pl-4 max-h-28 overflow-y-auto space-y-0.5">
                      {summary.errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between pt-2 border-t border-border/50">
          <Button
            type="button"
            variant="ghost"
            onClick={() => handleClose(false)}
            disabled={importing}
          >
            Cerrar
          </Button>
          <Button
            type="button"
            onClick={handleConfirmImport}
            disabled={importing || !parsed || totalDetectedRows === 0}
            className="gap-2"
          >
            {importing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Importando...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Ejecutar Importación ({totalDetectedRows})
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
