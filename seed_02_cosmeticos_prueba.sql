-- ======================================================================================
-- SEED 02 — TIENDA DE COSMÉTICOS CON LECTOR INFRARROJO ("Aura Cosméticos" | slug: aura-cosmeticos)
-- ======================================================================================
-- Propósito:
--   Crea un negocio aislado tipo "retail" optimizado para lector de código de barras
--   infrarrojo / láser (usa_comandas_cocina = false, usa_codigo_barras = true,
--   usa_stock_directo = true, usa_recetas_insumos = false) e inyecta:
--     • 5 Categorías de cosméticos y cuidado personal
--     • 12 Productos con códigos EAN-13 válidos + SKU + precio compra (costo) vs venta
--       (incluye 2 productos con stock bajo y 1 producto agotado en 0 para probar alertas)
--     • Movimientos 'inventario_inicial' en el Kardex de cada producto
--     • 4 Clientas de prueba con WhatsApp para probar el Directorio de Clientes
--
-- Códigos EAN-13 listos para escanear / digitar en POS Caja Rápida + Enter:
--   7702004003508  (Labial Mate Terciopelo Vino)          $28.000
--   7702004003515  (Labial Gloss Hidratante Nude)          $24.000
--   7702004003522  (Pestañina Waterproof Volumen Extremo)  $32.000
--   7702004003539  (Delineador Plumón Punta Fina Negro)    $19.500
--   7702004003546  (Base Líquida Cobertura Total Tono 02)  $48.000
--   7702004003553  (Polvo Compacto Matificante Beige)      $34.000
--   7702004003560  (Rubor Mineral Satinado Durazno)        $26.000
--   7702004003577  (Sérum Vitamina C 30ml Antiedad)        $56.000
--   7702004003584  (Agua Micelar Bifásica 400ml)           $29.000
--   7702004003591  (Protector Solar Facial Toque Seco SPF50) $52.000  [Stock Bajo: 3 / Min: 5]
--   7702004003607  (Set x8 Brochas Profesionales Kabuki)   $64.000  [Stock Bajo: 2 / Min: 4]
--   7702004003614  (Esponja Beauty Blender Lágrima)         $14.000  [Agotado: 0 / Min: 6]
--
-- Cómo ejecutar:
--   1. Abre el SQL Editor de Supabase y ejecuta este script completo.
--   2. Luego entra a /superadmin → Aura Cosméticos → Gestionar → Usuarios → + Crear Usuario
--      para crear el administrador de la tienda (ej. admin@auracosmeticos.com).
--   3. Inicia sesión por /login/aura-cosmeticos y abre POS / Caja para probar el lector infrarrojo.
-- ======================================================================================

BEGIN;

DO $$
DECLARE
  v_slug TEXT := 'aura-cosmeticos';
  v_tenant_id UUID;
  v_hours JSONB;

  -- Categorías
  v_cat_labios UUID;
  v_cat_rostro UUID;
  v_cat_skincare UUID;
  v_cat_brochas UUID;
  v_cat_kits UUID;
BEGIN
  -- 0. Idempotencia: evitar duplicar si el slug ya existe
  SELECT id INTO v_tenant_id
  FROM public.tenants
  WHERE slug = v_slug
  LIMIT 1;

  IF v_tenant_id IS NOT NULL THEN
    RAISE NOTICE 'El negocio "%" (%) ya existe con id=%. No se realizaron duplicados.', 'Aura Cosméticos', v_slug, v_tenant_id;
    RETURN;
  END IF;

  -- 1. Crear negocio usando la función oficial Multi-Tenant (presets Retail + Código de Barras)
  v_tenant_id := public.onboard_new_tenant(
    p_name                => 'Aura Cosméticos',
    p_slug                => v_slug,
    p_business_type       => 'retail',
    p_admin_user_id       => NULL,
    p_nit                 => '901.789.321-5',
    p_phone               => '573107778899',
    p_address             => 'Centro Comercial Plaza Central, Local 108',
    p_plan_code           => 'pro',
    p_monthly_price       => 99900,
    p_subscription_status => 'active',
    p_subscription_ends_at => (CURRENT_DATE + INTERVAL '30 days')::DATE,
    p_theme_preset        => 'rose-beauty',
    p_owner_notes         => 'Tienda de cosméticos de prueba con lector de código de barras infrarrojo'
  );

  -- 2. Completar datos fiscales y horarios de tienda online (/t/aura-cosmeticos)
  v_hours := jsonb_build_object(
    'monday',    jsonb_build_object('open', '09:00', 'close', '20:30', 'closed', false),
    'tuesday',   jsonb_build_object('open', '09:00', 'close', '20:30', 'closed', false),
    'wednesday', jsonb_build_object('open', '09:00', 'close', '20:30', 'closed', false),
    'thursday',  jsonb_build_object('open', '09:00', 'close', '20:30', 'closed', false),
    'friday',    jsonb_build_object('open', '09:00', 'close', '21:00', 'closed', false),
    'saturday',  jsonb_build_object('open', '09:00', 'close', '21:00', 'closed', false),
    'sunday',    jsonb_build_object('open', '10:00', 'close', '19:00', 'closed', false)
  );

  UPDATE public.restaurant_info
  SET slogan               = 'Belleza, maquillaje y cuidado facial auténtico',
      description          = 'Tienda especializada en maquillaje profesional, skincare y accesorios de belleza.',
      whatsapp_number      = '573107778899',
      tax_regime           = 'No responsable de IVA',
      footer_message       = E'GRACIAS POR TU COMPRA EN AURA COSMÉTICOS\nCambios válidos dentro de 8 días con tirilla y empaque sellado.',
      opening_hours        = v_hours,
      default_delivery_fee = 6000,
      default_tip_percentage = 0
  WHERE tenant_id = v_tenant_id;

  -- Agregar Nequi y Daviplata como medios de pago frecuentes en retail
  INSERT INTO public.payment_methods (tenant_id, name, is_active)
  VALUES
    (v_tenant_id, 'Nequi', true),
    (v_tenant_id, 'Daviplata', true)
  ON CONFLICT (tenant_id, name) DO NOTHING;

  -- 3. Categorías de Cosméticos
  INSERT INTO public.categories (tenant_id, name, sort_order, is_visible_online, show_in_app, show_in_store, show_in_qr)
  VALUES (v_tenant_id, 'Labiales y Ojos', 1, true, true, true, true)
  RETURNING id INTO v_cat_labios;

  INSERT INTO public.categories (tenant_id, name, sort_order, is_visible_online, show_in_app, show_in_store, show_in_qr)
  VALUES (v_tenant_id, 'Rostro y Bases', 2, true, true, true, true)
  RETURNING id INTO v_cat_rostro;

  INSERT INTO public.categories (tenant_id, name, sort_order, is_visible_online, show_in_app, show_in_store, show_in_qr)
  VALUES (v_tenant_id, 'Skincare Facial', 3, true, true, true, true)
  RETURNING id INTO v_cat_skincare;

  INSERT INTO public.categories (tenant_id, name, sort_order, is_visible_online, show_in_app, show_in_store, show_in_qr)
  VALUES (v_tenant_id, 'Brochas y Accesorios', 4, true, true, true, true)
  RETURNING id INTO v_cat_brochas;

  INSERT INTO public.categories (tenant_id, name, sort_order, is_visible_online, show_in_app, show_in_store, show_in_qr)
  VALUES (v_tenant_id, 'Kits y Regalos', 5, true, true, true, true)
  RETURNING id INTO v_cat_kits;

  -- 4. Catálogo Retail con Códigos EAN-13 válidos y Stock Directo 1:1
  INSERT INTO public.products (
    tenant_id, sku, barcode, name, description, price, cost, category_id,
    is_available, is_tax_included, is_favorite, is_visible_online,
    track_inventory, inventory_mode, stock_quantity, min_stock
  ) VALUES
    (
      v_tenant_id, 'COS-LAB-01', '7702004003508',
      'Labial Mate Terciopelo Vino',
      'Fórmula de larga duración 12h acabado aterciopelado sin resecar.',
      28000, 12500, v_cat_labios,
      true, true, true, true, true, 'direct', 24, 5
    ),
    (
      v_tenant_id, 'COS-LAB-02', '7702004003515',
      'Labial Gloss Hidratante Nude',
      'Brillo labial con ácido hialurónico y vitamina E.',
      24000, 10200, v_cat_labios,
      true, true, true, true, true, 'direct', 18, 5
    ),
    (
      v_tenant_id, 'COS-OJO-01', '7702004003522',
      'Pestañina Waterproof Volumen Extremo',
      'Máscara resistente al agua con cepillo curvo separador.',
      32000, 14800, v_cat_labios,
      true, true, true, true, true, 'direct', 15, 4
    ),
    (
      v_tenant_id, 'COS-OJO-02', '7702004003539',
      'Delineador Plumón Punta Fina Negro',
      'Trazo ultra preciso resistente al sudor, secado rápido.',
      19500, 8000, v_cat_labios,
      true, true, false, true, true, 'direct', 20, 5
    ),
    (
      v_tenant_id, 'COS-ROS-01', '7702004003546',
      'Base Líquida Cobertura Total Tono 02',
      'Acabado natural semi-mate, libre de aceites y comedogénicos.',
      48000, 23000, v_cat_rostro,
      true, true, true, true, true, 'direct', 12, 4
    ),
    (
      v_tenant_id, 'COS-ROS-02', '7702004003553',
      'Polvo Compacto Matificante Beige',
      'Controla brillo hasta por 8 horas con espejo y pomo incluido.',
      34000, 15500, v_cat_rostro,
      true, true, false, true, true, 'direct', 16, 4
    ),
    (
      v_tenant_id, 'COS-ROS-03', '7702004003560',
      'Rubor Mineral Satinado Durazno',
      'Alta pigmentación difuminable para todo tipo de piel.',
      26000, 11000, v_cat_rostro,
      true, true, false, true, true, 'direct', 14, 4
    ),
    (
      v_tenant_id, 'COS-SKN-01', '7702004003577',
      'Sérum Vitamina C 30ml Antiedad',
      'Iluminador antioxidante con 15% vitamina C pura + ácido ferúlico.',
      56000, 26500, v_cat_skincare,
      true, true, true, true, true, 'direct', 10, 3
    ),
    (
      v_tenant_id, 'COS-SKN-02', '7702004003584',
      'Agua Micelar Bifásica 400ml',
      'Desmaquillante suave para ojos y labios sin sensación grasosa.',
      29000, 13000, v_cat_skincare,
      true, true, false, true, true, 'direct', 22, 5
    ),
    (
      v_tenant_id, 'COS-SKN-03', '7702004003591',
      'Protector Solar Facial Toque Seco SPF50',
      'Protección UVA/UVB invisible sin residuo blanco (Alerta Stock Bajo).',
      52000, 25000, v_cat_skincare,
      true, true, true, true, true, 'direct', 3, 5
    ),
    (
      v_tenant_id, 'COS-BRO-01', '7702004003607',
      'Set x8 Brochas Profesionales Kabuki',
      'Cerdas sintéticas ultra suaves con estuche viajero (Alerta Stock Bajo).',
      64000, 29000, v_cat_brochas,
      true, true, false, true, true, 'direct', 2, 4
    ),
    (
      v_tenant_id, 'COS-ACC-01', '7702004003614',
      'Esponja Beauty Blender Lágrima',
      'Esponja libre de látex para difuminado uniforme (Agotado Demo).',
      14000, 4800, v_cat_brochas,
      true, true, false, true, true, 'direct', 0, 6
    );

  -- 5. Registrar movimientos iniciales en Kardex para los productos con stock > 0
  INSERT INTO public.inventory_movements (
    tenant_id, product_id, movement_type, quantity, previous_stock, new_stock, unit_cost, total_cost, notes
  )
  SELECT
    v_tenant_id,
    id,
    'inventario_inicial',
    stock_quantity,
    0,
    stock_quantity,
    COALESCE(cost, 0),
    ROUND(stock_quantity * COALESCE(cost, 0), 2),
    'Inventario inicial retail — Aura Cosméticos'
  FROM public.products
  WHERE tenant_id = v_tenant_id
    AND inventory_mode = 'direct'
    AND stock_quantity > 0;

  -- 6. Clientas de Prueba para Directorio de Clientes (/admin/customers)
  INSERT INTO public.customers (tenant_id, name, phone, notes)
  VALUES
    (v_tenant_id, 'Valentina Gómez',  '3112233445', 'Tono de base 02 · Piel mixta'),
    (v_tenant_id, 'Mariana Ospina',   '3015566778', 'Compra frecuente de skincare y protector solar'),
    (v_tenant_id, 'Daniela Castro',   '3189900112', 'Prefiere envíos por domicilio en jornada tarde'),
    (v_tenant_id, 'Natalia Vélez',    '3046677889', 'Maquilladora — aplica descuento frecuente');

  RAISE NOTICE '✅ Aura Cosméticos creada con éxito (tenant_id=%, login=/login/%, tienda=/t/%)',
    v_tenant_id, v_slug, v_slug;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
