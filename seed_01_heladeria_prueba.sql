-- ======================================================================================
-- SEED 01 — HELADERÍA DE PRUEBA ("Heladería Polar" | slug: heladeria-polar)
-- ======================================================================================
-- Propósito:
--   Crea un negocio aislado tipo "heladeria" con módulos de Mesas, Comandas, Recetas,
--   Insumos, Domicilios y Tienda Online (/t/heladeria-polar), e inyecta:
--     • Insumos y empaques + Kardex inicial (incluye 1 insumo en alerta de stock bajo)
--     • Grupos de modificadores obligatorios y extras vinculados a recetas
--     • Categorías y Productos con recetas por canal (mesa vs llevar/domicilio)
--     • 1 bebida con inventario directo + código de barras (ejemplo híbrido)
--     • Salones y mesas listos para mapa visual
--     • Clientes de prueba para mostrador/domicilio
--
-- Cómo ejecutar:
--   1. Abre el SQL Editor de Supabase y ejecuta este script completo.
--   2. Luego entra a /superadmin → Heladería Polar → Gestionar → Usuarios → + Crear Usuario
--      para crear el administrador del negocio (ej. admin@heladeriapolar.com).
--   3. Inicia sesión por /login/heladeria-polar o revisa el catálogo en /t/heladeria-polar.
-- ======================================================================================

BEGIN;

DO $$
DECLARE
  v_slug TEXT := 'heladeria-polar';
  v_tenant_id UUID;
  v_hours JSONB;

  -- Categorías
  v_cat_conos UUID;
  v_cat_copas UUID;
  v_cat_malteadas UUID;
  v_cat_bebidas UUID;

  -- Insumos
  v_sup_cono UUID;
  v_sup_vaso UUID;
  v_sup_cuchara UUID;
  v_sup_servilleta UUID;
  v_sup_fresa UUID;
  v_sup_vainilla UUID;
  v_sup_choco UUID;
  v_sup_fruta UUID;
  v_sup_chispas UUID;
  v_sup_arequipe UUID;
  v_sup_crema UUID;
  v_sup_leche UUID;
  v_sup_pitillo UUID;

  -- Modificadores
  v_grp_sabor UUID;
  v_grp_topping UUID;
  v_opt_fresa UUID;
  v_opt_vainilla UUID;
  v_opt_choco UUID;
  v_opt_chispas UUID;
  v_opt_arequipe UUID;
  v_opt_crema UUID;

  -- Productos
  v_prod_cono1 UUID;
  v_prod_cono2 UUID;
  v_prod_ensalada UUID;
  v_prod_copa UUID;
  v_prod_malteada UUID;
  v_prod_agua UUID;

  -- Salones
  v_area_salon UUID;
  v_area_terraza UUID;
BEGIN
  -- 0. Idempotencia: evitar duplicar si el slug ya existe
  SELECT id INTO v_tenant_id
  FROM public.tenants
  WHERE slug = v_slug
  LIMIT 1;

  IF v_tenant_id IS NOT NULL THEN
    RAISE NOTICE 'El negocio "%" (%) ya existe con id=%. No se realizaron duplicados.', 'Heladería Polar', v_slug, v_tenant_id;
    RETURN;
  END IF;

  -- 1. Crear negocio usando la función oficial Multi-Tenant (asigna módulos de Heladería)
  v_tenant_id := public.onboard_new_tenant(
    p_name                => 'Heladería Polar',
    p_slug                => v_slug,
    p_business_type       => 'heladeria',
    p_admin_user_id       => NULL,
    p_nit                 => '901.450.789-2',
    p_phone               => '573004445566',
    p_address             => 'Calle 45 # 18-24, Local 2',
    p_plan_code           => 'pro',
    p_monthly_price       => 99900,
    p_subscription_status => 'active',
    p_subscription_ends_at => (CURRENT_DATE + INTERVAL '30 days')::DATE,
    p_theme_preset        => 'rose-beauty',
    p_owner_notes         => 'Heladería de prueba creada con script semilla SQL'
  );

  -- 2. Completar datos fiscales, horarios de tienda online y domicilio
  v_hours := jsonb_build_object(
    'monday',    jsonb_build_object('open', '08:00', 'close', '22:00', 'closed', false),
    'tuesday',   jsonb_build_object('open', '08:00', 'close', '22:00', 'closed', false),
    'wednesday', jsonb_build_object('open', '08:00', 'close', '22:00', 'closed', false),
    'thursday',  jsonb_build_object('open', '08:00', 'close', '22:00', 'closed', false),
    'friday',    jsonb_build_object('open', '08:00', 'close', '23:00', 'closed', false),
    'saturday',  jsonb_build_object('open', '08:00', 'close', '23:00', 'closed', false),
    'sunday',    jsonb_build_object('open', '09:00', 'close', '22:00', 'closed', false)
  );

  UPDATE public.restaurant_info
  SET slogan               = 'Helados artesanales, copas y ensaladas de frutas',
      description          = 'Heladería artesanal con sabores naturales, copas especiales y malteadas.',
      whatsapp_number      = '573004445566',
      tax_regime           = 'No responsable de IVA',
      footer_message       = E'¡GRACIAS POR DISFRUTAR EN HELADERÍA POLAR!\nSíguenos en redes como @heladeriapolar',
      opening_hours        = v_hours,
      default_delivery_fee = 4000,
      default_tip_percentage = 0
  WHERE tenant_id = v_tenant_id;

  -- 3. Insumos y Empaques (con stock inicial y Kardex)
  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-EMP-01', 'Cono Waffle Artesanal', 'empaque', 'und', 120, 25, 420, true)
  RETURNING id INTO v_sup_cono;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-EMP-02', 'Vaso Copón 12oz', 'empaque', 'und', 100, 20, 380, true)
  RETURNING id INTO v_sup_vaso;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-EMP-03', 'Cuchara Biodegradable', 'empaque', 'und', 300, 50, 70, true)
  RETURNING id INTO v_sup_cuchara;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-EMP-04', 'Servilleta', 'empaque', 'und', 500, 100, 25, true)
  RETURNING id INTO v_sup_servilleta;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-EMP-05', 'Pitillo Ecológico (Stock Bajo Demo)', 'empaque', 'und', 10, 30, 60, true)
  RETURNING id INTO v_sup_pitillo;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-HEL-01', 'Helado Fresa Cremoso', 'helado', 'g', 5000, 1000, 22, true)
  RETURNING id INTO v_sup_fresa;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-HEL-02', 'Helado Vainilla Bourbon', 'helado', 'g', 5000, 1000, 20, true)
  RETURNING id INTO v_sup_vainilla;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-HEL-03', 'Helado Chocolate Belga', 'helado', 'g', 4500, 1000, 25, true)
  RETURNING id INTO v_sup_choco;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-FRU-01', 'Mezcla Fruta Picada', 'fruta', 'g', 6000, 1200, 14, true)
  RETURNING id INTO v_sup_fruta;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-TOP-01', 'Chispas de Chocolate', 'topping', 'g', 2000, 300, 30, true)
  RETURNING id INTO v_sup_chispas;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-TOP-02', 'Salsa de Arequipe', 'topping', 'g', 1800, 300, 26, true)
  RETURNING id INTO v_sup_arequipe;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-LAC-01', 'Crema Chantilly', 'lacteo', 'g', 2500, 400, 19, true)
  RETURNING id INTO v_sup_crema;

  INSERT INTO public.supply_items (tenant_id, sku, name, category, unit, current_stock, min_stock, unit_cost, is_active)
  VALUES (v_tenant_id, 'POL-LAC-02', 'Leche Entera Base Malteada', 'lacteo', 'ml', 10000, 2000, 5, true)
  RETURNING id INTO v_sup_leche;

  -- Registrar movimientos iniciales en Kardex para todos los insumos
  INSERT INTO public.inventory_movements (
    tenant_id, supply_item_id, movement_type, quantity, previous_stock, new_stock, unit_cost, total_cost, notes
  )
  SELECT
    v_tenant_id,
    id,
    'inventario_inicial',
    current_stock,
    0,
    current_stock,
    unit_cost,
    ROUND(current_stock * unit_cost, 2),
    'Carga inicial de pruebas — Heladería Polar'
  FROM public.supply_items
  WHERE tenant_id = v_tenant_id;

  -- 4. Categorías del Menú
  INSERT INTO public.categories (tenant_id, name, sort_order, is_visible_online, show_in_app, show_in_store, show_in_qr)
  VALUES (v_tenant_id, 'Conos y Vasos', 1, true, true, true, true)
  RETURNING id INTO v_cat_conos;

  INSERT INTO public.categories (tenant_id, name, sort_order, is_visible_online, show_in_app, show_in_store, show_in_qr)
  VALUES (v_tenant_id, 'Copas y Ensaladas', 2, true, true, true, true)
  RETURNING id INTO v_cat_copas;

  INSERT INTO public.categories (tenant_id, name, sort_order, is_visible_online, show_in_app, show_in_store, show_in_qr)
  VALUES (v_tenant_id, 'Malteadas', 3, true, true, true, true)
  RETURNING id INTO v_cat_malteadas;

  INSERT INTO public.categories (tenant_id, name, sort_order, is_visible_online, show_in_app, show_in_store, show_in_qr)
  VALUES (v_tenant_id, 'Bebidas Frías', 4, true, true, true, true)
  RETURNING id INTO v_cat_bebidas;

  -- 5. Grupos de Modificadores + Opciones + Recetas de Modificador
  INSERT INTO public.modifier_groups (tenant_id, name, public_name, price_logic, min_selection, max_selection)
  VALUES (v_tenant_id, 'Sabor de Helado (1 Bola)', 'Elige tu sabor', 'sum', 1, 1)
  RETURNING id INTO v_grp_sabor;

  INSERT INTO public.modifier_groups (tenant_id, name, public_name, price_logic, min_selection, max_selection)
  VALUES (v_tenant_id, 'Toppings y Salsas', 'Adiciona tus toppings', 'sum', 0, 2)
  RETURNING id INTO v_grp_topping;

  INSERT INTO public.modifier_options (tenant_id, group_id, name, price_extra)
  VALUES (v_tenant_id, v_grp_sabor, 'Fresa Natural', 0) RETURNING id INTO v_opt_fresa;

  INSERT INTO public.modifier_options (tenant_id, group_id, name, price_extra)
  VALUES (v_tenant_id, v_grp_sabor, 'Vainilla Bourbon', 0) RETURNING id INTO v_opt_vainilla;

  INSERT INTO public.modifier_options (tenant_id, group_id, name, price_extra)
  VALUES (v_tenant_id, v_grp_sabor, 'Chocolate Belga', 500) RETURNING id INTO v_opt_choco;

  INSERT INTO public.modifier_options (tenant_id, group_id, name, price_extra)
  VALUES (v_tenant_id, v_grp_topping, 'Chispas de Chocolate', 1500) RETURNING id INTO v_opt_chispas;

  INSERT INTO public.modifier_options (tenant_id, group_id, name, price_extra)
  VALUES (v_tenant_id, v_grp_topping, 'Salsa de Arequipe', 1500) RETURNING id INTO v_opt_arequipe;

  INSERT INTO public.modifier_options (tenant_id, group_id, name, price_extra)
  VALUES (v_tenant_id, v_grp_topping, 'Crema Chantilly', 2000) RETURNING id INTO v_opt_crema;

  -- Vincular cada sabor/topping al insumo que descuenta automáticamente al elegirse
  INSERT INTO public.modifier_option_recipes (tenant_id, modifier_option_id, supply_item_id, quantity_per_selection)
  VALUES
    (v_tenant_id, v_opt_fresa,    v_sup_fresa,    90),
    (v_tenant_id, v_opt_vainilla, v_sup_vainilla, 90),
    (v_tenant_id, v_opt_choco,    v_sup_choco,    90),
    (v_tenant_id, v_opt_chispas,  v_sup_chispas,  25),
    (v_tenant_id, v_opt_arequipe, v_sup_arequipe, 30),
    (v_tenant_id, v_opt_crema,    v_sup_crema,    40);

  -- 6. Productos (5 con Receta + 1 Bebida Directa con Código de Barras)
  INSERT INTO public.products (
    tenant_id, sku, name, description, price, cost, category_id,
    is_available, is_tax_included, is_favorite, is_visible_online,
    track_inventory, inventory_mode
  ) VALUES (
    v_tenant_id, 'POL-CON-01', 'Cono 1 Bola',
    'Cono waffle crocante con 1 bola de helado artesanal a elección.',
    6500, 2425, v_cat_conos,
    true, true, true, true,
    true, 'recipe'
  ) RETURNING id INTO v_prod_cono1;

  INSERT INTO public.products (
    tenant_id, sku, name, description, price, cost, category_id,
    is_available, is_tax_included, is_favorite, is_visible_online,
    track_inventory, inventory_mode
  ) VALUES (
    v_tenant_id, 'POL-CON-02', 'Cono Doble Waffle',
    'Cono waffle grande con 2 bolas de helado y salsa de arequipe.',
    10500, 4450, v_cat_conos,
    true, true, true, true,
    true, 'recipe'
  ) RETURNING id INTO v_prod_cono2;

  INSERT INTO public.products (
    tenant_id, sku, name, description, price, cost, category_id,
    is_available, is_tax_included, is_favorite, is_visible_online,
    track_inventory, inventory_mode
  ) VALUES (
    v_tenant_id, 'POL-ENS-01', 'Ensalada de Frutas Especial',
    'Fruta fresca picada, crema chantilly, chispas y 1 bola de helado a elección.',
    14500, 5200, v_cat_copas,
    true, true, true, true,
    true, 'recipe'
  ) RETURNING id INTO v_prod_ensalada;

  INSERT INTO public.products (
    tenant_id, sku, name, description, price, cost, category_id,
    is_available, is_tax_included, is_favorite, is_visible_online,
    track_inventory, inventory_mode
  ) VALUES (
    v_tenant_id, 'POL-COP-01', 'Copa Polar Tentación',
    'Copa generosa de fresa y chocolate con crema chantilly, chispas y arequipe.',
    16000, 6200, v_cat_copas,
    true, true, false, true,
    true, 'recipe'
  ) RETURNING id INTO v_prod_copa;

  INSERT INTO public.products (
    tenant_id, sku, name, description, price, cost, category_id,
    is_available, is_tax_included, is_favorite, is_visible_online,
    track_inventory, inventory_mode
  ) VALUES (
    v_tenant_id, 'POL-MAL-01', 'Malteada Cremosa 12oz',
    'Batido cremoso con leche fría, crema chantilly y sabor a elección.',
    12000, 4100, v_cat_malteadas,
    true, true, true, true,
    true, 'recipe'
  ) RETURNING id INTO v_prod_malteada;

  -- Bebida embotellada (inventario directo 1:1 + código de barras dentro de la heladería)
  INSERT INTO public.products (
    tenant_id, sku, barcode, name, description, price, cost, category_id,
    is_available, is_tax_included, is_favorite, is_visible_online,
    track_inventory, inventory_mode, stock_quantity, min_stock
  ) VALUES (
    v_tenant_id, 'POL-BEB-01', '7702090001129', 'Agua Embotellada Sin Gas 600ml',
    'Botella sellada de venta directa.',
    3500, 1400, v_cat_bebidas,
    true, true, false, true,
    true, 'direct', 24, 6
  ) RETURNING id INTO v_prod_agua;

  INSERT INTO public.inventory_movements (
    tenant_id, product_id, movement_type, quantity, previous_stock, new_stock, unit_cost, total_cost, notes
  ) VALUES (
    v_tenant_id, v_prod_agua, 'inventario_inicial', 24, 0, 24, 1400, 33600,
    'Stock inicial bebida directa — Heladería Polar'
  );

  -- Vincular Modificadores a Productos
  INSERT INTO public.product_modifiers (tenant_id, product_id, group_id)
  VALUES
    (v_tenant_id, v_prod_cono1,    v_grp_sabor),
    (v_tenant_id, v_prod_cono1,    v_grp_topping),
    (v_tenant_id, v_prod_cono2,    v_grp_sabor),
    (v_tenant_id, v_prod_cono2,    v_grp_topping),
    (v_tenant_id, v_prod_ensalada, v_grp_sabor),
    (v_tenant_id, v_prod_ensalada, v_grp_topping),
    (v_tenant_id, v_prod_malteada, v_grp_sabor),
    (v_tenant_id, v_prod_malteada, v_grp_topping);

  -- Recetas Base por Producto (diferenciando empaque solo para llevar/domicilio)
  INSERT INTO public.product_recipes (
    tenant_id, product_id, supply_item_id, quantity_per_unit, waste_percentage, applies_to_order_type, notes
  ) VALUES
    -- Cono 1 Bola (el sabor lo descuenta el modificador obligatorio)
    (v_tenant_id, v_prod_cono1, v_sup_cono,       1, 0, 'all', 'Cono base'),
    (v_tenant_id, v_prod_cono1, v_sup_servilleta, 1, 0, 'all', NULL),

    -- Cono Doble Waffle
    (v_tenant_id, v_prod_cono2, v_sup_cono,       1, 0, 'all', 'Cono base'),
    (v_tenant_id, v_prod_cono2, v_sup_vainilla,  90, 0, 'all', 'Segunda bola base'),
    (v_tenant_id, v_prod_cono2, v_sup_arequipe,  25, 0, 'all', NULL),
    (v_tenant_id, v_prod_cono2, v_sup_servilleta, 2, 0, 'all', NULL),

    -- Ensalada de Frutas Especial
    (v_tenant_id, v_prod_ensalada, v_sup_fruta,      250, 5, 'all', 'Incluye 5% merma técnica de pelado'),
    (v_tenant_id, v_prod_ensalada, v_sup_crema,       40, 0, 'all', NULL),
    (v_tenant_id, v_prod_ensalada, v_sup_servilleta,   2, 0, 'all', NULL),
    (v_tenant_id, v_prod_ensalada, v_sup_vaso,         1, 0, 'llevar_domicilio', 'Vaso desechable solo para llevar/domicilio'),
    (v_tenant_id, v_prod_ensalada, v_sup_cuchara,      1, 0, 'llevar_domicilio', 'Cuchara desechable solo para llevar/domicilio'),

    -- Copa Polar Tentación (receta fija completa)
    (v_tenant_id, v_prod_copa, v_sup_fresa,      90, 0, 'all', NULL),
    (v_tenant_id, v_prod_copa, v_sup_choco,      90, 0, 'all', NULL),
    (v_tenant_id, v_prod_copa, v_sup_crema,      45, 0, 'all', NULL),
    (v_tenant_id, v_prod_copa, v_sup_chispas,    20, 0, 'all', NULL),
    (v_tenant_id, v_prod_copa, v_sup_arequipe,   30, 0, 'all', NULL),
    (v_tenant_id, v_prod_copa, v_sup_vaso,        1, 0, 'llevar_domicilio', NULL),
    (v_tenant_id, v_prod_copa, v_sup_cuchara,     1, 0, 'llevar_domicilio', NULL),

    -- Malteada Cremosa
    (v_tenant_id, v_prod_malteada, v_sup_leche,      220, 0, 'all', NULL),
    (v_tenant_id, v_prod_malteada, v_sup_crema,       35, 0, 'all', NULL),
    (v_tenant_id, v_prod_malteada, v_sup_vaso,         1, 0, 'all', NULL),
    (v_tenant_id, v_prod_malteada, v_sup_pitillo,      1, 0, 'all', NULL);

  -- 7. Áreas / Salones y Mesas para el Mapa Visual
  INSERT INTO public.areas (tenant_id, name, is_active)
  VALUES (v_tenant_id, 'Salón Principal', true)
  RETURNING id INTO v_area_salon;

  INSERT INTO public.areas (tenant_id, name, is_active)
  VALUES (v_tenant_id, 'Terraza', true)
  RETURNING id INTO v_area_terraza;

  INSERT INTO public.tables (tenant_id, name, area_id, capacity, status, x_position, y_position, shape, size_label, is_active)
  VALUES
    (v_tenant_id, 'Mesa 1',    v_area_salon,   4, 'libre', 40,  40,  'square', 'small',  true),
    (v_tenant_id, 'Mesa 2',    v_area_salon,   4, 'libre', 180, 40,  'square', 'small',  true),
    (v_tenant_id, 'Mesa 3',    v_area_salon,   6, 'libre', 320, 40,  'round',  'medium', true),
    (v_tenant_id, 'Mesa 4',    v_area_salon,   2, 'libre', 40,  180, 'round',  'small',  true),
    (v_tenant_id, 'Terraza 1', v_area_terraza, 4, 'libre', 40,  40,  'square', 'small',  true),
    (v_tenant_id, 'Terraza 2', v_area_terraza, 6, 'libre', 200, 40,  'round',  'large',  true);

  -- 8. Clientes de Prueba
  INSERT INTO public.customers (tenant_id, name, phone, notes)
  VALUES
    (v_tenant_id, 'Camila Rodríguez', '3104567890', 'Prefiere helado de chocolate belga y entrega en portería'),
    (v_tenant_id, 'Julián Restrepo',  '3158899001', 'Cliente frecuente de ensaladas sin crema'),
    (v_tenant_id, 'Sofía Herrera',    '3201122334', 'Calle 48 # 21-15 Apto 402');

  RAISE NOTICE '✅ Heladería Polar creada con éxito (tenant_id=%, login=/login/%, tienda=/t/%)',
    v_tenant_id, v_slug, v_slug;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
