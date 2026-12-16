-- ======================================================================================
--  reset_tienda_por_tenant.sql — Formateo Seguro de Una Sola Tienda (Multi-Tenant SaaS)
-- ======================================================================================
--  PROPÓSITO:
--   Permite entregar una tienda 100% limpia después de hacer pruebas o capacitaciones
--   sin afectar a los demás comercios del sistema y conservando intactos el nombre,
--   slug, logo, tema, plan/módulos, configuraciones, usuarios, métodos de pago,
--   categorías de gastos e impresoras.
--
--  CONSULTA AUXILIAR (ejecútala aparte si necesitas buscar tu tienda antes de formatear):
--   SELECT t.id AS tenant_id, t.slug, t.name, p.id AS user_id, p.email, p.role
--   FROM public.tenants t
--   LEFT JOIN public.profiles p ON p.tenant_id = t.id
--   ORDER BY t.created_at DESC;
--
--  QUÉ SE BORRA SIEMPRE (solo de la tienda seleccionada):
--   - Órdenes, ítems, modificadores de ítems y pagos (orders, order_items, order_item_modifiers, payments)
--   - Turnos / arqueos de caja y conciliaciones TransferYA (cash_registers, transfer_reconciliations)
--   - Gastos registrados (expenses)
--   - Movimientos históricos del Kardex (inventory_movements)
--   - Cartera / créditos (credit_transactions)
--   - Facturas, ítems y abonos de proveedores (supplier_invoice_items, supplier_payments, supplier_invoices)
--   - Colas de impresión (print_jobs, cola_impresion)
--   - Libera todas las mesas ocupadas y reinicia el consecutivo de órdenes a #1 (tenants.last_order_number = 0)
--
--  QUÉ SE CONSERVA SIEMPRE INTACTO:
--   - Identidad de la tienda: tenants (nombre, slug, logo, tema, plan, active_modules, transferya_merchant_id)
--   - Datos del negocio y tickets: restaurant_info (nombre, logo, NIT, dirección, horarios, pie de ticket)
--   - Usuarios y permisos: auth.users, profiles, role_permissions
--   - Configuración operativa: payment_methods, expense_categories, printers
--   - Todas las DEMÁS tiendas del sistema (aislamiento estricto por tenant_id)
--
--  INTERRUPTORES OPCIONALES (ajusta true / false abajo antes de ejecutar):
--   - v_borrar_catalogo       : false = conserva productos, precios, costos, categorías, modificadores, insumos y recetas
--                               true  = borra todo el catálogo, categorías, modificadores, insumos y recetas
--   - v_reiniciar_stock_en_cero: true = (solo si v_borrar_catalogo = false) deja stock_quantity=0 y current_stock=0
--   - v_borrar_clientes       : false = conserva clientes (con saldo en $0) | true = borra clientes
--   - v_borrar_proveedores    : false = conserva proveedores (con deuda en $0) | true = borra proveedores
--   - v_borrar_salas_y_mesas  : false = conserva salas y mesas (liberadas) | true = borra mesas y áreas
-- ======================================================================================

BEGIN;

DO $$
DECLARE
  -- ====================================================================================
  -- 1. IDENTIFICAR LA TIENDA A FORMATEAR (llena SOLO UNO de estos 3 campos)
  -- ====================================================================================
  v_tenant_slug TEXT := NULL;   -- Ej: 'los-2-krnales'
  v_tenant_id   UUID := NULL;   -- Ej: '00000000-0000-0000-0000-000000000000'
  v_user_id     UUID := NULL;   -- Ej: '567da565-794f-4e71-a585-9e98d78d839b'

  -- ====================================================================================
  -- 2. SEGURO DE CONFIRMACIÓN (debe ser true para ejecutar el borrado)
  --    Si lo dejas en false, hace una prueba en seco y te muestra qué tienda detectó.
  -- ====================================================================================
  v_confirmar_formateo BOOLEAN := false;

  -- ====================================================================================
  -- 3. INTERRUPTORES DE ALCANCE (personaliza según cómo quieras entregar la tienda)
  -- ====================================================================================
  v_borrar_catalogo         BOOLEAN := false; -- false = mantiene productos, precios, categorías, insumos y recetas
  v_reiniciar_stock_en_cero BOOLEAN := false; -- true  = deja stock de productos e insumos en 0 (si conservas catálogo)
  v_borrar_clientes         BOOLEAN := false; -- false = mantiene clientes (saldo $0) | true = borra clientes
  v_borrar_proveedores      BOOLEAN := false; -- false = mantiene proveedores (deuda $0) | true = borra proveedores
  v_borrar_salas_y_mesas    BOOLEAN := false; -- false = mantiene salas y mesas libres | true = borra mesas y áreas

  -- Variables internas
  v_selectors_count  INTEGER := 0;
  v_target_tenant_id UUID;
  v_target_name      TEXT;
  v_target_slug      TEXT;
  v_rows             INTEGER := 0;
BEGIN
  -- Validar que se haya especificado exactamente un selector
  IF v_tenant_slug IS NOT NULL AND btrim(v_tenant_slug) <> '' THEN
    v_selectors_count := v_selectors_count + 1;
  END IF;
  IF v_tenant_id IS NOT NULL THEN
    v_selectors_count := v_selectors_count + 1;
  END IF;
  IF v_user_id IS NOT NULL THEN
    v_selectors_count := v_selectors_count + 1;
  END IF;

  IF v_selectors_count = 0 THEN
    RAISE EXCEPTION 'Debes especificar exactamente un identificador: v_tenant_slug, v_tenant_id o v_user_id.';
  ELSIF v_selectors_count > 1 THEN
    RAISE EXCEPTION 'Llena SOLO UNO de los 3 identificadores (v_tenant_slug, v_tenant_id o v_user_id) y deja los otros dos en NULL.';
  END IF;

  -- Resolver tienda destino
  IF v_tenant_id IS NOT NULL THEN
    SELECT id, name, slug
    INTO v_target_tenant_id, v_target_name, v_target_slug
    FROM public.tenants
    WHERE id = v_tenant_id;
  ELSIF v_tenant_slug IS NOT NULL AND btrim(v_tenant_slug) <> '' THEN
    SELECT id, name, slug
    INTO v_target_tenant_id, v_target_name, v_target_slug
    FROM public.tenants
    WHERE lower(slug) = lower(btrim(v_tenant_slug));
  ELSE
    SELECT t.id, t.name, t.slug
    INTO v_target_tenant_id, v_target_name, v_target_slug
    FROM public.profiles p
    JOIN public.tenants t ON t.id = p.tenant_id
    WHERE p.id = v_user_id;
  END IF;

  IF v_target_tenant_id IS NULL THEN
    RAISE EXCEPTION 'No se encontró ninguna tienda válida con el identificador proporcionado.';
  END IF;

  -- Seguro contra ejecución accidental (dry-run informativo)
  IF NOT v_confirmar_formateo THEN
    RAISE EXCEPTION 'MODO SEGURO (sin cambios aplicados): Tienda detectada -> "%" (slug: %, id: %). Cambia v_confirmar_formateo := true para ejecutar el formateo.',
      v_target_name, v_target_slug, v_target_tenant_id;
  END IF;

  RAISE NOTICE 'Iniciando formateo de tienda "%" (slug: %, id: %)...',
    v_target_name, v_target_slug, v_target_tenant_id;

  -- ====================================================================================
  -- FASE A: LIMPIEZA TRANSACCIONAL OBLIGATORIA (orden estricto por Foreign Keys)
  -- ====================================================================================

  -- 1. Liberar mesas ocupadas antes de eliminar órdenes
  IF to_regclass('public.tables') IS NOT NULL THEN
    UPDATE public.tables
    SET status = 'libre',
        current_order_id = NULL,
        current_waiter_id = NULL,
        printed_control = false
    WHERE tenant_id = v_target_tenant_id;
  END IF;

  -- 2. Compras y abonos a proveedores (antes de expenses, cash_registers, inventory_movements y suppliers)
  IF to_regclass('public.supplier_invoice_items') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.supplier_invoice_items WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - supplier_invoice_items eliminados: %', v_rows;
  END IF;

  IF to_regclass('public.supplier_payments') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.supplier_payments WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - supplier_payments eliminados: %', v_rows;
  END IF;

  IF to_regclass('public.supplier_invoices') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.supplier_invoices WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - supplier_invoices eliminadas: %', v_rows;
  END IF;

  -- 3. Movimientos de crédito / cartera (antes de payments, orders, cash_registers y customers)
  IF to_regclass('public.credit_transactions') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.credit_transactions WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - credit_transactions eliminadas: %', v_rows;
  END IF;

  -- 4. Conciliaciones TransferYA, colas de impresión y Kardex
  IF to_regclass('public.transfer_reconciliations') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.transfer_reconciliations WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - transfer_reconciliations eliminadas: %', v_rows;
  END IF;

  IF to_regclass('public.cola_impresion') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.cola_impresion WHERE tenant_id = $1' USING v_target_tenant_id;
  END IF;

  IF to_regclass('public.print_jobs') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.print_jobs WHERE tenant_id = $1' USING v_target_tenant_id;
  END IF;

  IF to_regclass('public.inventory_movements') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.inventory_movements WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - inventory_movements (Kardex) eliminados: %', v_rows;
  END IF;

  -- 5. Pagos, gastos, ítems de orden, órdenes y arqueos de caja
  IF to_regclass('public.payments') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.payments WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - payments eliminados: %', v_rows;
  END IF;

  IF to_regclass('public.expenses') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.expenses WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - expenses eliminados: %', v_rows;
  END IF;

  IF to_regclass('public.order_item_modifiers') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.order_item_modifiers WHERE tenant_id = $1' USING v_target_tenant_id;
  END IF;

  IF to_regclass('public.order_items') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.order_items WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - order_items eliminados: %', v_rows;
  END IF;

  IF to_regclass('public.orders') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.orders WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - orders eliminadas: %', v_rows;
  END IF;

  IF to_regclass('public.cash_registers') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.cash_registers WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - cash_registers eliminados: %', v_rows;
  END IF;

  -- 6. Reiniciar consecutivo de órdenes de la tienda para que la próxima venta sea #1
  UPDATE public.tenants
  SET last_order_number = 0,
      updated_at = timezone('utc', now())
  WHERE id = v_target_tenant_id;

  -- ====================================================================================
  -- FASE B: INTERRUPTORES OPCIONALES DE CATÁLOGO / STOCK / CLIENTES / PROVEEDORES / MESAS
  -- ====================================================================================

  IF v_borrar_catalogo THEN
    IF to_regclass('public.supplier_catalog') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.supplier_catalog WHERE tenant_id = $1 AND (product_id IS NOT NULL OR supply_item_id IS NOT NULL OR category_id IS NOT NULL)'
        USING v_target_tenant_id;
    END IF;

    IF to_regclass('public.modifier_option_recipes') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.modifier_option_recipes WHERE tenant_id = $1' USING v_target_tenant_id;
    END IF;

    IF to_regclass('public.product_recipes') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.product_recipes WHERE tenant_id = $1' USING v_target_tenant_id;
    END IF;

    IF to_regclass('public.product_modifiers') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.product_modifiers WHERE tenant_id = $1' USING v_target_tenant_id;
    END IF;

    IF to_regclass('public.modifier_options') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.modifier_options WHERE tenant_id = $1' USING v_target_tenant_id;
    END IF;

    IF to_regclass('public.modifier_groups') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.modifier_groups WHERE tenant_id = $1' USING v_target_tenant_id;
    END IF;

    IF to_regclass('public.category_printers') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.category_printers WHERE tenant_id = $1' USING v_target_tenant_id;
    END IF;

    IF to_regclass('public.products') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.products WHERE tenant_id = $1' USING v_target_tenant_id;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      RAISE NOTICE '  - products eliminados: %', v_rows;
    END IF;

    IF to_regclass('public.categories') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.categories WHERE tenant_id = $1' USING v_target_tenant_id;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      RAISE NOTICE '  - categories eliminadas: %', v_rows;
    END IF;

    IF to_regclass('public.supply_items') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.supply_items WHERE tenant_id = $1' USING v_target_tenant_id;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      RAISE NOTICE '  - supply_items eliminados: %', v_rows;
    END IF;
  ELSIF v_reiniciar_stock_en_cero THEN
    IF to_regclass('public.products') IS NOT NULL THEN
      UPDATE public.products
      SET stock_quantity = 0
      WHERE tenant_id = v_target_tenant_id;
    END IF;

    IF to_regclass('public.supply_items') IS NOT NULL THEN
      UPDATE public.supply_items
      SET current_stock = 0,
          updated_at = timezone('utc', now())
      WHERE tenant_id = v_target_tenant_id;
    END IF;

    RAISE NOTICE '  - Stock de productos e insumos reiniciado a 0 (precios y costos conservados).';
  END IF;

  IF v_borrar_clientes AND to_regclass('public.customers') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.customers WHERE tenant_id = $1' USING v_target_tenant_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    RAISE NOTICE '  - customers eliminados: %', v_rows;
  END IF;

  IF v_borrar_proveedores THEN
    IF to_regclass('public.supplier_catalog') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.supplier_catalog WHERE tenant_id = $1' USING v_target_tenant_id;
    END IF;

    IF to_regclass('public.suppliers') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.suppliers WHERE tenant_id = $1' USING v_target_tenant_id;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      RAISE NOTICE '  - suppliers eliminados: %', v_rows;
    END IF;
  END IF;

  IF v_borrar_salas_y_mesas THEN
    IF to_regclass('public.tables') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.tables WHERE tenant_id = $1' USING v_target_tenant_id;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      RAISE NOTICE '  - tables eliminadas: %', v_rows;
    END IF;

    IF to_regclass('public.areas') IS NOT NULL THEN
      EXECUTE 'DELETE FROM public.areas WHERE tenant_id = $1' USING v_target_tenant_id;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      RAISE NOTICE '  - areas eliminadas: %', v_rows;
    END IF;
  END IF;

  RAISE NOTICE 'Formateo completado exitosamente para "%" (slug: %).', v_target_name, v_target_slug;
END $$;

COMMIT;
