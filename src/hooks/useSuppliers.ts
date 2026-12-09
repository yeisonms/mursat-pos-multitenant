import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  buildPurchaseMovementNotes,
  computePurchaseLineTotal,
  formatSupplierDeleteError,
  isMissingSupplierItemsTableError,
  isMissingSuppliersTableError,
  previewWeightedAverageCost,
} from "@/lib/supplierUtils";
import type {
  Supplier,
  SupplierCatalogItem,
  SupplierInvoice,
  SupplierInvoiceItem,
  SupplierInvoiceItemType,
  SupplierInvoiceStatus,
  SupplierPayment,
  SupplierPaymentOrigin,
} from "@/types/database";

export function useSuppliers() {
  const { tenantId } = useAuth();
  return useQuery<{ rows: Supplier[]; missingTable: boolean }>({
    queryKey: ["suppliers", "all", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return { rows: [], missingTable: false };
      const { data, error } = await supabase
        .from("suppliers" as any)
        .select("*")
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });

      if (error) {
        if (isMissingSuppliersTableError(error)) {
          return { rows: [], missingTable: true };
        }
        throw error;
      }

      const rows = ((data ?? []) as any[]).map((r) => ({
        ...r,
        credit_days: Number(r.credit_days || 0),
        specialty_tags: Array.isArray(r.specialty_tags) ? r.specialty_tags : [],
      })) as Supplier[];
      return { rows, missingTable: false };
    },
  });
}

export function useSupplierCatalog() {
  const { tenantId } = useAuth();
  return useQuery<SupplierCatalogItem[]>({
    queryKey: ["supplier-catalog", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("supplier_catalog" as any)
        .select("*")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false });
      if (error) {
        if (isMissingSuppliersTableError(error)) return [];
        throw error;
      }
      return ((data ?? []) as any[]).map((r) => ({
        ...r,
        last_cost: r.last_cost !== null && r.last_cost !== undefined ? Number(r.last_cost) : null,
      })) as SupplierCatalogItem[];
    },
  });
}

export function useSupplierInvoices() {
  const { tenantId } = useAuth();
  return useQuery<SupplierInvoice[]>({
    queryKey: ["supplier-invoices", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("supplier_invoices" as any)
        .select("*")
        .eq("tenant_id", tenantId)
        .order("due_date", { ascending: true });
      if (error) {
        if (isMissingSuppliersTableError(error)) return [];
        throw error;
      }
      return ((data ?? []) as any[]).map((r) => ({
        ...r,
        total_amount: Number(r.total_amount || 0),
        paid_amount: Number(r.paid_amount || 0),
      })) as SupplierInvoice[];
    },
  });
}

export function useSupplierInvoiceItems() {
  const { tenantId } = useAuth();
  return useQuery<{ rows: SupplierInvoiceItem[]; missingTable: boolean }>({
    queryKey: ["supplier-invoice-items", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return { rows: [], missingTable: false };
      const { data, error } = await supabase
        .from("supplier_invoice_items" as any)
        .select("*")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: true });
      if (error) {
        if (isMissingSupplierItemsTableError(error) || isMissingSuppliersTableError(error)) {
          return { rows: [], missingTable: true };
        }
        throw error;
      }
      const rows = ((data ?? []) as any[]).map((r) => ({
        ...r,
        quantity: Number(r.quantity || 0),
        unit_cost: Number(r.unit_cost || 0),
        line_total: Number(r.line_total || 0),
        applied_to_inventory: Boolean(r.applied_to_inventory),
      })) as SupplierInvoiceItem[];
      return { rows, missingTable: false };
    },
  });
}

export function useSupplierPayments() {
  const { tenantId } = useAuth();
  return useQuery<SupplierPayment[]>({
    queryKey: ["supplier-payments", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("supplier_payments" as any)
        .select("*")
        .eq("tenant_id", tenantId)
        .order("payment_date", { ascending: false });
      if (error) {
        if (isMissingSuppliersTableError(error)) return [];
        throw error;
      }
      return ((data ?? []) as any[]).map((r) => ({
        ...r,
        amount: Number(r.amount || 0),
      })) as SupplierPayment[];
    },
  });
}

export function useCreateSupplier() {
  const qc = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async (
      input: Omit<Supplier, "id" | "tenant_id" | "created_at" | "updated_at">
    ) => {
      const { data, error } = await supabase
        .from("suppliers" as any)
        .insert({
          ...(tenantId ? { tenant_id: tenantId } : {}),
          name: input.name.trim(),
          tax_id: input.tax_id?.trim() || null,
          contact_name: input.contact_name?.trim() || null,
          phone: input.phone?.trim() || null,
          email: input.email?.trim() || null,
          city: input.city?.trim() || null,
          address: input.address?.trim() || null,
          credit_days: Math.max(0, Math.round(Number(input.credit_days || 0))),
          payment_details: input.payment_details?.trim() || null,
          specialty_tags: (input.specialty_tags ?? [])
            .map((t) => t.trim())
            .filter(Boolean),
          notes: input.notes?.trim() || null,
          is_active: input.is_active ?? true,
        })
        .select()
        .single();
      if (error) throw error;
      return data as unknown as Supplier;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}

export function useUpdateSupplier() {
  const qc = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<Omit<Supplier, "id" | "tenant_id">> & { id: string }) => {
      const patch: Record<string, unknown> = {
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
        ...(updates.tax_id !== undefined ? { tax_id: updates.tax_id?.trim() || null } : {}),
        ...(updates.contact_name !== undefined
          ? { contact_name: updates.contact_name?.trim() || null }
          : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone?.trim() || null } : {}),
        ...(updates.email !== undefined ? { email: updates.email?.trim() || null } : {}),
        ...(updates.city !== undefined ? { city: updates.city?.trim() || null } : {}),
        ...(updates.address !== undefined ? { address: updates.address?.trim() || null } : {}),
        ...(updates.credit_days !== undefined
          ? { credit_days: Math.max(0, Math.round(Number(updates.credit_days || 0))) }
          : {}),
        ...(updates.payment_details !== undefined
          ? { payment_details: updates.payment_details?.trim() || null }
          : {}),
        ...(updates.specialty_tags !== undefined
          ? {
              specialty_tags: updates.specialty_tags
                .map((t) => t.trim())
                .filter(Boolean),
            }
          : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes?.trim() || null } : {}),
        ...(updates.is_active !== undefined ? { is_active: updates.is_active } : {}),
      };

      let query = supabase.from("suppliers" as any).update(patch).eq("id", id);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query.select().single();
      if (error) throw error;
      return data as unknown as Supplier;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}

export function useDeleteSupplier() {
  const qc = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      let query = supabase.from("suppliers" as any).delete().eq("id", id);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { error } = await query;
      if (error) {
        const formatted = formatSupplierDeleteError(error);
        const friendly = new Error(formatted.description) as Error & { title?: string };
        friendly.title = formatted.title;
        throw friendly;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      qc.invalidateQueries({ queryKey: ["supplier-catalog"] });
    },
  });
}

export function useAddSupplierCatalogItem() {
  const qc = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      supplier_id: string;
      category_id?: string | null;
      product_id?: string | null;
      supply_item_id?: string | null;
      custom_label?: string | null;
      supplier_sku?: string | null;
      last_cost?: number | null;
      notes?: string | null;
    }) => {
      const { data, error } = await supabase
        .from("supplier_catalog" as any)
        .insert({
          ...(tenantId ? { tenant_id: tenantId } : {}),
          supplier_id: input.supplier_id,
          category_id: input.category_id || null,
          product_id: input.product_id || null,
          supply_item_id: input.supply_item_id || null,
          custom_label: input.custom_label?.trim() || null,
          supplier_sku: input.supplier_sku?.trim() || null,
          last_cost:
            input.last_cost !== undefined && input.last_cost !== null && !Number.isNaN(input.last_cost)
              ? Math.max(0, Number(input.last_cost))
              : null,
          notes: input.notes?.trim() || null,
        })
        .select()
        .single();
      if (error) throw error;
      return data as unknown as SupplierCatalogItem;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supplier-catalog"] });
    },
  });
}

export function useDeleteSupplierCatalogItem() {
  const qc = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      let query = supabase.from("supplier_catalog" as any).delete().eq("id", id);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supplier-catalog"] });
    },
  });
}

export interface PurchaseLineInput {
  item_type: SupplierInvoiceItemType;
  product_id?: string | null;
  supply_item_id?: string | null;
  description: string;
  quantity: number;
  unit_cost: number;
}

export interface CreateSupplierInvoiceResult {
  invoice: SupplierInvoice;
  inventoryEntriesCount: number;
  catalogSyncedCount: number;
  itemsTableMissing: boolean;
}

export function useCreateSupplierInvoice() {
  const qc = useQueryClient();
  const { tenantId, user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      supplier_id: string;
      supplier_name?: string | null;
      invoice_number?: string | null;
      issue_date: string;
      due_date: string;
      total_amount: number;
      notes?: string | null;
      items?: PurchaseLineInput[];
      apply_to_inventory?: boolean;
      sync_supplier_catalog?: boolean;
      immediate_payment?: {
        amount: number;
        payment_method: string;
        origin: SupplierPaymentOrigin;
        notes?: string | null;
      } | null;
    }): Promise<CreateSupplierInvoiceResult> => {
      const items = (input.items ?? []).filter(
        (line) => Number(line.quantity) > 0 && line.description.trim().length > 0
      );

      const amount = Math.round(Number(input.total_amount) * 100) / 100;
      if (!amount || amount <= 0) {
        throw new Error("El valor de la factura debe ser mayor a $0.");
      }

      if (input.immediate_payment) {
        const payAmt = Math.round(Number(input.immediate_payment.amount) * 100) / 100;
        if (payAmt <= 0 || payAmt > amount + 1) {
          throw new Error("El monto del pago inicial debe ser mayor a $0 y no superar el total de la factura.");
        }
        if (input.immediate_payment.origin === "caja") {
          let checkReg = supabase
            .from("cash_registers")
            .select("id")
            .eq("status", "open")
            .limit(1);
          if (tenantId) checkReg = checkReg.eq("tenant_id", tenantId);
          const { data: openRegs } = await checkReg;
          if (!openRegs?.[0]) {
            throw new Error(
              "No hay una caja abierta en este momento. Abre caja o registra el pago inicial desde «Banco / Independiente»."
            );
          }
        }
      }

      const { data, error } = await supabase
        .from("supplier_invoices" as any)
        .insert({
          ...(tenantId ? { tenant_id: tenantId } : {}),
          supplier_id: input.supplier_id,
          invoice_number: input.invoice_number?.trim() || null,
          issue_date: input.issue_date,
          due_date: input.due_date,
          total_amount: amount,
          paid_amount: 0,
          status: "pendiente",
          notes: input.notes?.trim() || null,
          created_by: user?.id ?? null,
        })
        .select()
        .single();
      if (error) throw error;

      const createdInvoice = data as unknown as SupplierInvoice;
      let inventoryEntriesCount = 0;
      let catalogSyncedCount = 0;
      let itemsTableMissing = false;

      if (items.length > 0) {
        const movementNotes = buildPurchaseMovementNotes({
          supplierName: input.supplier_name,
          invoiceNumber: input.invoice_number,
          extraNotes: input.notes,
        });

        const itemRowsToInsert: Record<string, unknown>[] = [];

        for (const line of items) {
          const qty = Number(line.quantity);
          const unitCost = Math.max(0, Number(line.unit_cost || 0));
          const lineTotal = computePurchaseLineTotal(qty, unitCost);
          let appliedToInventory = false;
          let movementId: string | null = null;

          // 1. Ingresar automáticamente al Kardex (Stock + CPP) si el usuario lo activó
          if (input.apply_to_inventory) {
            if (line.item_type === "product" && line.product_id) {
              const { data: movId, error: movErr } = await supabase.rpc(
                "register_product_stock_movement",
                {
                  p_product_id: line.product_id,
                  p_movement_type: "compra_entrada",
                  p_quantity: qty,
                  p_unit_cost: unitCost,
                  p_notes: movementNotes,
                }
              );
              if (movErr) throw movErr;
              appliedToInventory = true;
              movementId = (movId as string) ?? null;
              inventoryEntriesCount += 1;
            } else if (line.item_type === "supply" && line.supply_item_id) {
              const { data: curSupply } = await supabase
                .from("supply_items")
                .select("current_stock, unit_cost")
                .eq("id", line.supply_item_id)
                .single();

              const weightedAvgCost = curSupply
                ? previewWeightedAverageCost(
                    Number(curSupply.current_stock || 0),
                    Number(curSupply.unit_cost || 0),
                    qty,
                    unitCost
                  )
                : unitCost;

              const { data: movId, error: movErr } = await supabase.rpc(
                "register_inventory_movement",
                {
                  p_supply_item_id: line.supply_item_id,
                  p_movement_type: "compra_entrada",
                  p_quantity: qty,
                  p_unit_cost: unitCost,
                  p_notes: movementNotes,
                }
              );
              if (movErr) throw movErr;

              await supabase
                .from("supply_items")
                .update({
                  unit_cost: weightedAvgCost,
                  updated_at: new Date().toISOString(),
                })
                .eq("id", line.supply_item_id);

              appliedToInventory = true;
              movementId = (movId as string) ?? null;
              inventoryEntriesCount += 1;
            }
          }

          // 2. Sincronizar catálogo del proveedor (último costo de compra)
          if (
            input.sync_supplier_catalog &&
            ((line.item_type === "product" && line.product_id) ||
              (line.item_type === "supply" && line.supply_item_id))
          ) {
            let existingQ = supabase
              .from("supplier_catalog" as any)
              .select("id")
              .eq("supplier_id", input.supplier_id)
              .limit(1);
            if (tenantId) existingQ = existingQ.eq("tenant_id", tenantId);
            if (line.item_type === "product" && line.product_id) {
              existingQ = existingQ.eq("product_id", line.product_id);
            } else if (line.item_type === "supply" && line.supply_item_id) {
              existingQ = existingQ.eq("supply_item_id", line.supply_item_id);
            }
            const { data: existingLinks } = await existingQ;
            const existingLink = existingLinks?.[0] as { id?: string } | undefined;

            if (existingLink?.id) {
              await supabase
                .from("supplier_catalog" as any)
                .update({ last_cost: unitCost })
                .eq("id", existingLink.id);
              catalogSyncedCount += 1;
            } else {
              const { error: catInsErr } = await supabase
                .from("supplier_catalog" as any)
                .insert({
                  ...(tenantId ? { tenant_id: tenantId } : {}),
                  supplier_id: input.supplier_id,
                  product_id: line.item_type === "product" ? line.product_id || null : null,
                  supply_item_id: line.item_type === "supply" ? line.supply_item_id || null : null,
                  last_cost: unitCost,
                });
              if (!catInsErr) catalogSyncedCount += 1;
            }
          }

          itemRowsToInsert.push({
            ...(tenantId ? { tenant_id: tenantId } : {}),
            invoice_id: createdInvoice.id,
            supplier_id: input.supplier_id,
            item_type: line.item_type,
            product_id: line.item_type === "product" ? line.product_id || null : null,
            supply_item_id: line.item_type === "supply" ? line.supply_item_id || null : null,
            description: line.description.trim(),
            quantity: qty,
            unit_cost: unitCost,
            line_total: lineTotal,
            applied_to_inventory: appliedToInventory,
            inventory_movement_id: movementId,
          });
        }

        if (itemRowsToInsert.length > 0) {
          const { error: itemsErr } = await supabase
            .from("supplier_invoice_items" as any)
            .insert(itemRowsToInsert);
          if (itemsErr) {
            if (isMissingSupplierItemsTableError(itemsErr)) {
              itemsTableMissing = true;
            } else {
              throw itemsErr;
            }
          }
        }
      }

      // 3. Pago inicial opcional (Contado o abono al registrar la factura)
      if (input.immediate_payment && Number(input.immediate_payment.amount) > 0) {
        const payAmt = Math.round(Number(input.immediate_payment.amount) * 100) / 100;
        let openRegisterId: string | null = null;
        let createdExpenseId: string | null = null;

        if (input.immediate_payment.origin === "caja") {
          let regQuery = supabase
            .from("cash_registers")
            .select("id, total_withdrawn")
            .eq("status", "open")
            .order("opened_at", { ascending: false })
            .limit(1);
          if (tenantId) regQuery = regQuery.eq("tenant_id", tenantId);
          const { data: openRegs } = await regQuery;
          const openReg = openRegs?.[0];
          if (openReg) {
            openRegisterId = openReg.id;

            let catQuery = supabase
              .from("expense_categories")
              .select("id, name")
              .ilike("name", "%proveedor%")
              .limit(1);
            if (tenantId) catQuery = catQuery.eq("tenant_id", tenantId);
            const { data: existingCats } = await catQuery;
            let categoryId = existingCats?.[0]?.id ?? null;

            if (!categoryId) {
              const { data: newCat } = await supabase
                .from("expense_categories")
                .insert({
                  ...(tenantId ? { tenant_id: tenantId } : {}),
                  name: "Pago a Proveedores",
                })
                .select("id")
                .single();
              categoryId = newCat?.id ?? null;
            }

            if (categoryId) {
              const invoiceLabel = createdInvoice.invoice_number
                ? `Factura #${createdInvoice.invoice_number}`
                : "Compra a proveedor";
              const { data: createdExp } = await supabase
                .from("expenses")
                .insert({
                  ...(tenantId ? { tenant_id: tenantId } : {}),
                  expense_date: input.issue_date,
                  amount: payAmt,
                  category_id: categoryId,
                  provider: input.supplier_name?.trim() || null,
                  payment_method: input.immediate_payment.payment_method,
                  receipt_type: "Pago Proveedor",
                  notes: [invoiceLabel, input.immediate_payment.notes?.trim()]
                    .filter(Boolean)
                    .join(" · "),
                  cash_register_id: openRegisterId,
                })
                .select("id")
                .single();
              createdExpenseId = createdExp?.id ?? null;

              await supabase
                .from("cash_registers")
                .update({
                  total_withdrawn: Number(openReg.total_withdrawn || 0) + payAmt,
                })
                .eq("id", openRegisterId);
            }
          }
        }

        const { error: payErr } = await supabase.from("supplier_payments" as any).insert({
          ...(tenantId ? { tenant_id: tenantId } : {}),
          supplier_id: input.supplier_id,
          invoice_id: createdInvoice.id,
          cash_register_id: openRegisterId,
          expense_id: createdExpenseId,
          amount: payAmt,
          payment_date: input.issue_date,
          payment_method: input.immediate_payment.payment_method,
          origin: input.immediate_payment.origin,
          notes: input.immediate_payment.notes?.trim() || "Pago inicial al registrar factura",
          created_by: user?.id ?? null,
        });
        if (payErr) throw payErr;

        const nextStatus: SupplierInvoiceStatus =
          payAmt >= amount - 0.01 ? "pagada" : "parcial";
        await supabase
          .from("supplier_invoices" as any)
          .update({ paid_amount: payAmt, status: nextStatus })
          .eq("id", createdInvoice.id);
        createdInvoice.paid_amount = payAmt;
        createdInvoice.status = nextStatus;
      }

      return {
        invoice: createdInvoice,
        inventoryEntriesCount,
        catalogSyncedCount,
        itemsTableMissing,
      };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supplier-invoices"] });
      qc.invalidateQueries({ queryKey: ["supplier-invoice-items"] });
      qc.invalidateQueries({ queryKey: ["supplier-catalog"] });
      qc.invalidateQueries({ queryKey: ["supplier-payments"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["supply_items"] });
      qc.invalidateQueries({ queryKey: ["inventory_movements"] });
      qc.invalidateQueries({ queryKey: ["product_kardex_movements"] });
      qc.invalidateQueries({ queryKey: ["profitability-movements"] });
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["cash-registers"] });
    },
  });
}

export function useDeleteSupplierInvoice() {
  const qc = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      let query = supabase.from("supplier_invoices" as any).delete().eq("id", id);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supplier-invoices"] });
      qc.invalidateQueries({ queryKey: ["supplier-payments"] });
    },
  });
}

/**
 * Registra un abono o pago total contra una factura de proveedor.
 * Si `origin === "caja"`, vincula el pago al arqueo abierto y crea un egreso de caja
 * para que la gaveta física cuadre exactamente al cierre.
 */
export function useRecordSupplierPayment() {
  const qc = useQueryClient();
  const { tenantId, user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      invoice: SupplierInvoice;
      supplierName: string;
      amount: number;
      payment_date: string;
      payment_method: string;
      origin: SupplierPaymentOrigin;
      notes?: string | null;
    }) => {
      const amount = Math.round(Number(input.amount) * 100) / 100;
      const pending = Math.max(0, input.invoice.total_amount - input.invoice.paid_amount);
      if (amount <= 0) throw new Error("El monto del pago debe ser mayor a $0.");
      if (amount > pending + 1) {
        throw new Error(
          `El monto excede el saldo pendiente ($${Math.round(pending).toLocaleString("es-CO")}).`
        );
      }

      let openRegisterId: string | null = null;
      let createdExpenseId: string | null = null;

      if (input.origin === "caja") {
        let regQuery = supabase
          .from("cash_registers")
          .select("id, total_withdrawn")
          .eq("status", "open")
          .order("opened_at", { ascending: false })
          .limit(1);
        if (tenantId) regQuery = regQuery.eq("tenant_id", tenantId);
        const { data: openRegs } = await regQuery;
        const openReg = openRegs?.[0];
        if (!openReg) {
          throw new Error(
            "No hay una caja abierta en este momento. Abre caja o registra el pago con origen «Banco / Independiente»."
          );
        }
        openRegisterId = openReg.id;

        // Buscar o crear categoría de gasto "Pago a Proveedores" para registrar el retiro de caja
        let catQuery = supabase
          .from("expense_categories")
          .select("id, name")
          .ilike("name", "%proveedor%")
          .limit(1);
        if (tenantId) catQuery = catQuery.eq("tenant_id", tenantId);
        const { data: existingCats } = await catQuery;
        let categoryId = existingCats?.[0]?.id ?? null;

        if (!categoryId) {
          const { data: newCat } = await supabase
            .from("expense_categories")
            .insert({
              ...(tenantId ? { tenant_id: tenantId } : {}),
              name: "Pago a Proveedores",
            })
            .select("id")
            .single();
          categoryId = newCat?.id ?? null;
        }

        if (categoryId) {
          const invoiceLabel = input.invoice.invoice_number
            ? `Factura #${input.invoice.invoice_number}`
            : "Cuenta por pagar";
          const { data: createdExpense } = await supabase
            .from("expenses")
            .insert({
              ...(tenantId ? { tenant_id: tenantId } : {}),
              expense_date: input.payment_date,
              amount,
              category_id: categoryId,
              provider: input.supplierName,
              payment_method: input.payment_method,
              receipt_type: "Pago Proveedor",
              notes: [invoiceLabel, input.notes?.trim()].filter(Boolean).join(" · "),
              cash_register_id: openRegisterId,
            })
            .select("id")
            .single();
          createdExpenseId = createdExpense?.id ?? null;

          // Sincronizar total_withdrawn del arqueo abierto
          await supabase
            .from("cash_registers")
            .update({
              total_withdrawn: Number(openReg.total_withdrawn || 0) + amount,
            })
            .eq("id", openRegisterId);
        }
      }

      const { data: paymentRow, error: payErr } = await supabase
        .from("supplier_payments" as any)
        .insert({
          ...(tenantId ? { tenant_id: tenantId } : {}),
          supplier_id: input.invoice.supplier_id,
          invoice_id: input.invoice.id,
          cash_register_id: openRegisterId,
          expense_id: createdExpenseId,
          amount,
          payment_date: input.payment_date,
          payment_method: input.payment_method,
          origin: input.origin,
          notes: input.notes?.trim() || null,
          created_by: user?.id ?? null,
        })
        .select()
        .single();
      if (payErr) throw payErr;

      const nextPaid = Math.min(
        input.invoice.total_amount,
        Math.round((input.invoice.paid_amount + amount) * 100) / 100
      );
      const nextStatus: SupplierInvoiceStatus =
        nextPaid >= input.invoice.total_amount - 0.01
          ? "pagada"
          : nextPaid > 0
          ? "parcial"
          : "pendiente";

      let invUpdate = supabase
        .from("supplier_invoices" as any)
        .update({ paid_amount: nextPaid, status: nextStatus })
        .eq("id", input.invoice.id);
      if (tenantId) invUpdate = invUpdate.eq("tenant_id", tenantId);
      const { error: invErr } = await invUpdate;
      if (invErr) throw invErr;

      return paymentRow as unknown as SupplierPayment;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supplier-invoices"] });
      qc.invalidateQueries({ queryKey: ["supplier-payments"] });
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["cash-registers"] });
    },
  });
}

export function useDeleteSupplierPayment() {
  const qc = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async (params: { payment: SupplierPayment; invoice: SupplierInvoice }) => {
      const { payment, invoice } = params;

      // Si el pago generó un gasto en caja, eliminarlo y revertir total_withdrawn
      if (payment.expense_id) {
        let expDel = supabase.from("expenses").delete().eq("id", payment.expense_id);
        if (tenantId) expDel = expDel.eq("tenant_id", tenantId);
        await expDel;

        if (payment.cash_register_id) {
          const { data: reg } = await supabase
            .from("cash_registers")
            .select("id, total_withdrawn")
            .eq("id", payment.cash_register_id)
            .maybeSingle();
          if (reg) {
            await supabase
              .from("cash_registers")
              .update({
                total_withdrawn: Math.max(0, Number(reg.total_withdrawn || 0) - payment.amount),
              })
              .eq("id", reg.id);
          }
        }
      }

      let delQ = supabase.from("supplier_payments" as any).delete().eq("id", payment.id);
      if (tenantId) delQ = delQ.eq("tenant_id", tenantId);
      const { error: delErr } = await delQ;
      if (delErr) throw delErr;

      const nextPaid = Math.max(
        0,
        Math.round((invoice.paid_amount - payment.amount) * 100) / 100
      );
      const nextStatus: SupplierInvoiceStatus =
        nextPaid >= invoice.total_amount - 0.01
          ? "pagada"
          : nextPaid > 0
          ? "parcial"
          : "pendiente";

      let invUpd = supabase
        .from("supplier_invoices" as any)
        .update({ paid_amount: nextPaid, status: nextStatus })
        .eq("id", invoice.id);
      if (tenantId) invUpd = invUpd.eq("tenant_id", tenantId);
      const { error: invErr } = await invUpd;
      if (invErr) throw invErr;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supplier-invoices"] });
      qc.invalidateQueries({ queryKey: ["supplier-payments"] });
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["cash-registers"] });
    },
  });
}
