# Plan de Pruebas Integrales y Checklist Go-Live — Bloque 3 (Mursat POS Multi-Tenant)

Este documento define las pruebas de certificación previas a la salida a producción (**Go-Live**) para validar:
1. **Aislamiento total Multi-Tenant** entre distintos comercios (`tenant_id` + RLS + sesiones + `localStorage`).
2. **Flujo operativo completo de punta a punta** (Retail con código de barras, Gastronomía con recetas/mesas, Pagos Mixtos, Descuentos, Anulaciones, Kardex, Arqueos y P&G).
3. **Configuración de Despliegue HTTPS y Seguridad** en producción (Vercel + Supabase Auth + Edge Functions).

---

## 0. Validación Técnica Previa (Completada en repositorio)

Antes de iniciar las pruebas manuales en navegador, confirmar que el build actual pasa limpio:

```powershell
npx tsc --noEmit
npx vitest run
npm run build
```

- [x] TypeScript sin errores (`0` errores)
- [x] Suite automatizada (`12` archivos / `46` pruebas unitarias aprobadas)
- [x] Bundle de producción y PWA generados en `dist/`

---

## 1. Escenario de Prueba Multi-Tenant (2 Negocios en Paralelo)

Para comprobar que dos comercios reales nunca comparten ni mezclan datos, usa **dos navegadores distintos** (o **Ventana Normal** para Negocio A y **Ventana Incógnito** para Negocio B):

| Actor / Sesión | Negocio | Rubro | Portal de Acceso |
| :--- | :--- | :--- | :--- |
| **Superadmin (Mursat Solutions)** | Torre de Control | Plataforma SaaS | `/auth` → `/superadmin` |
| **Negocio A (Existente)** | **Divanas** (`divanas`) | Retail / Cosméticos (`usa_codigo_barras`, `usa_stock_directo`, `usa_comandas_cocina = false`) | `/login/divanas` y `/t/divanas` |
| **Negocio B (Prueba Nueva)** | **Bistro Prueba** (`bistro-prueba`) | Restaurante / Heladería (`usa_mesas`, `usa_comandas_cocina`, `usa_recetas_insumos`, `usa_domicilios`) | `/login/bistro-prueba` y `/t/bistro-prueba` |

---

## 2. Casos de Prueba — Portal 1: Consola Master (`/superadmin`)

| ID | Caso de Prueba | Pasos | Resultado Esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **SA-01** | Alta de Negocio B con Admin | En `/superadmin`, pulsar **+ Nuevo Cliente / Negocio**. Crear `Bistro Prueba` (`slug: bistro-prueba`), tipo `heladeria` o `restaurante`, plan `Plan Profesional`, tema `amber-bistro`, y completar correo/clave del dueño. | Se crea el tenant, se asigna el usuario administrador sin sacar al Superadmin de `/superadmin`, y se abre la pestaña **Enviar Acceso**. | [x ] |
| **SA-02** | Carga de Logo y Tema desde Superadmin | Abrir **Gestionar** sobre `divanas` → pestaña **Módulos y Tema**. Subir logo PNG/JPG, elegir tema `rose-beauty` y guardar. | El logo se guarda en `<tenant_id>/brand` en Storage y aparece en la tarjeta del tenant. | [x ] |
| **SA-03** | Modo Soporte y Retorno | Desde `/superadmin`, pulsar **Entrar a Tienda** sobre `divanas`. Navegar a `/admin/products`. Luego pulsar **Salir de Modo Soporte** en el banner superior oscuro. | Entra al panel de `divanas` viendo solo sus datos; al salir vuelve intacto a `/superadmin`. | [x ] |
| **SA-04** | Suspensión por Mora (`is_active = false`) | En **Plan y Cobro** de `bistro-prueba`, cambiar estado a **Suspendido** y guardar. En la ventana incógnito de `bistro-prueba`, recargar la página. | La sesión de `bistro-prueba` queda bloqueada con la pantalla **"Negocio temporalmente inactivo"** sin poder operar POS ni Admin. Al reactivar a `active` y recargar, vuelve a operar normalmente. | [x ] |
| **SA-05** | Gestión Remota de Usuarios | En **Gestionar → Usuarios**, crear un usuario rol `cajero` para `divanas`, desactivar/reactivar o cambiar rol. | El cajero creado solo puede iniciar sesión en `divanas` y ve únicamente módulos permitidos para `cajero`. | [ x] |

---

## 3. Casos de Prueba — Aislamiento Estricto entre Negocios (Seguridad RLS)

Ejecutar con **Divanas** abierto en navegador normal y **Bistro Prueba** en navegador incógnito:

| ID | Prueba de Aislamiento | Pasos | Resultado Esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **ISO-01** | Separación de Portales Login | Estando logueado como Superadmin en la pestaña 1, abrir `/login/divanas` en la pestaña 2. | Muestra aviso claro de sesión activa (sin redirigir silenciosamente al panel de Superadmin al iniciar sesión con el usuario de Divanas). | [ x] |
| **ISO-02** | Aislamiento de Catálogo, Categorías y Clientes | Crear 3 productos y 2 clientes en `divanas`; crear 2 insumos, 2 productos y 1 cliente en `bistro-prueba`. | En `divanas` no aparece nada de `bistro-prueba` y viceversa. | [x ] |
| **ISO-03** | Numeración Consecutiva Independiente | Realizar una venta en `divanas` y una venta en `bistro-prueba`. | Cada negocio maneja su propia secuencia `#1, #2, #3...` en `order_number` sin saltos cruzados. | [x ] |
| **ISO-04** | Aislamiento de Arqueos, Ventas y P&G | Abrir caja con base `\$100.000` en `divanas` y base `\$50.000` en `bistro-prueba`. Cerrar ventas en ambos. | Cada arqueo y cada Estado de Resultados (P&G) suma únicamente las ventas, costos y gastos de su propio `tenant_id`. | [x ] |
| **ISO-05** | Aislamiento de Plantillas de Gastos Fijos | Configurar `Arriendo Divanas = \$2.500.000` en **Gastos → Plantilla Gastos Fijos** de `divanas`. Iniciar sesión en `bistro-prueba` en el **mismo navegador** (sin incógnito) y abrir la plantilla. | `bistro-prueba` NO ve los valores guardados de `divanas` (clave `mursat_fixed_expense_templates_<tenant_id>`). | [ x] |
| **ISO-06** | Aislamiento de Tienda Pública `/t/:slug` | Abrir `/t/divanas` y `/t/bistro-prueba`. Agregar productos en `/t/divanas` y cambiar a `/t/bistro-prueba`. | Cada tienda carga su propio logo, nombre, catálogo y carrito independiente por `slug`. | [x ] |
| **ISO-07** | Bloqueo de Rutas por Módulo Desactivado | En `divanas` (Retail con `usa_mesas = false` y `usa_recetas_insumos = false`), intentar navegar manualmente a `/admin/insumos`, `/admin/recetas` o `/restaurant/tables`. | `ProtectedRoute` bloquea/redirige porque los módulos no están activos para ese tenant. | [x ] |
| **ISO-08** | Aislamiento de Alertas en Tiempo Real | Enviar un pedido web en `/t/bistro-prueba`. Observar el POS de `divanas`. | La campana y alerta sonora solo suenan en `bistro-prueba`, nunca en `divanas`. En `/t/*`, `/login/*` y `/superadmin` nunca suena la alarma. | [x ] |

---

## 4. Casos de Prueba Funcionales — Flujo Retail (`divanas`)

| ID | Módulo | Pasos de Prueba | Resultado Esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **RET-01** | Generación EAN-13 y Etiquetas | En `/admin/products` → **Nuevo Producto**, pulsar el ícono de varita mágica para generar EAN-13, asignar Costo `\$12.000`, Precio `\$25.000`, Stock Inicial `10`, Stock Mínimo `3`. Guardar y pulsar el ícono de impresora en la fila del producto. | Genera código `200...` válido, calcula margen `52.0%`, muestra vista previa SVG Code 128B y abre impresión en **50×25 mm** y **Hoja A4**. | [ ] |
| **RET-02** | Excel Maestro Retail | Abrir **Excel Maestro** en `/admin/products` y descargar **Plantilla Retail**. Subir un `.xlsx` con 2 productos nuevos con SKU y código de barras. | Descarga `plantilla_retail_divanas.xlsx` solo con hojas de producto + guía (sin insumos/recetas) e importa el stock inicial en Kardex. | [ ] |
| **RET-03** | Lector Láser en Caja Rápida | Ir a `/restaurant/counter` (con caja abierta). Escanear con pistola láser (o escribir código + `Enter`). Escanear el mismo código 2 veces seguidas. | Agrega `+1` al instante con beep de confirmación y acumula cantidad `2` sin pasar por cocina. | [ ] |
| **RET-04** | Descuento + Pago Mixto + Devuelta + Recibo 80mm | Pulsar **Cobrar y Cerrar Venta**. Activar **Aplicar Descuento** (`10%`), activar **Pago Mixto** (`Efectivo` + `Nequi`), ingresar billete en la parte de efectivo y dejar activo **Imprimir recibo (80mm)**. Confirmar. | Calcula neto con 10% de descuento, calcula cambio exacto sobre el efectivo, cierra la orden en 1 paso (`cerrado`), inserta 2 filas en `payments`, descuenta stock en Kardex e imprime tirilla 80mm con logo, NIT, descuento y desglose mixto. | [ ] |
| **RET-05** | Kardex y Filtro Stock Bajo | En `/admin/products`: (a) revisar botón **Stock Bajo / Agotados (N)**; (b) registrar una **Compra / Entrada (+)** cambiando el costo unitario; (c) abrir **Kardex / Movimientos**. | El filtro muestra productos con `stock <= min_stock`; la compra recalcula el **CPP (Costo Promedio Ponderado)** y el Kardex audita la compra y la venta anterior. | [ ] |
| **RET-06** | Directorio de Clientes (`/admin/customers`) | Crear cliente con teléfono WhatsApp, asociar una venta a ese cliente y abrir su ficha en **Ventas → Directorio de Clientes**. | Muestra nº de compras, total gastado, ticket promedio, listado de facturas y botón funcional de WhatsApp. | [ ] |
| **RET-07** | Anulación / Devolución de Venta Cerrada | En **Ventas**, seleccionar la venta cerrada en **RET-04** y pulsar **Anular Venta / Devolución**. Escribir motivo y confirmar. | La orden cambia a `cancelado`, se eliminan sus pagos (el efectivo esperado del arqueo baja automáticamente) y en **Kardex / Movimientos** aparece `reversion_cancelacion` sumando de vuelta las unidades. | [ ] |
| **RET-08** | Arqueo de Caja y Exportación | Cerrar caja en **Ventas → Arqueos** contando solo efectivo físico; luego exportar Excel en **Ventas** y en **Rentabilidad (P&G)**. | El arqueo cuadra `Efectivo Esperado = Base + Ventas Efectivo - Egresos Efectivo` (separando Nequi/Transferencias). El Excel se descarga con nombre `ventas_divanas_...` y encabezado de **Divanas**. | [ ] |

---

## 5. Verificación SQL Directa en Supabase (Auditoría de Integridad)

Ejecutar estas consultas de solo lectura en el **SQL Editor** de Supabase después de correr las pruebas de la Sección 3 y 4:

```sql
-- 1. Confirmar que NO existen registros operativos huérfanos (tenant_id NULL)
SELECT 'products' AS tabla, COUNT(*) AS sin_tenant FROM public.products WHERE tenant_id IS NULL
UNION ALL
SELECT 'orders', COUNT(*) FROM public.orders WHERE tenant_id IS NULL
UNION ALL
SELECT 'order_items', COUNT(*) FROM public.order_items WHERE tenant_id IS NULL
UNION ALL
SELECT 'payments', COUNT(*) FROM public.payments WHERE tenant_id IS NULL
UNION ALL
SELECT 'inventory_movements', COUNT(*) FROM public.inventory_movements WHERE tenant_id IS NULL
UNION ALL
SELECT 'cash_registers', COUNT(*) FROM public.cash_registers WHERE tenant_id IS NULL
UNION ALL
SELECT 'expenses', COUNT(*) FROM public.expenses WHERE tenant_id IS NULL
UNION ALL
SELECT 'customers', COUNT(*) FROM public.customers WHERE tenant_id IS NULL;
-- Resultado esperado: 0 en todas las filas.

-- 2. Confirmar que no existen movimientos con tenant_id distinto al de su orden o producto
SELECT m.id, m.tenant_id AS mov_tenant, o.tenant_id AS order_tenant, p.tenant_id AS prod_tenant
FROM public.inventory_movements m
LEFT JOIN public.orders o ON o.id = m.reference_order_id
LEFT JOIN public.products p ON p.id = m.product_id
WHERE (o.id IS NOT NULL AND m.tenant_id <> o.tenant_id)
   OR (p.id IS NOT NULL AND m.tenant_id <> p.tenant_id);
-- Resultado esperado: 0 filas.

-- 3. Verificar numeración consecutiva independiente por tenant
SELECT t.slug, MIN(o.order_number) AS min_num, MAX(o.order_number) AS max_num, COUNT(o.id) AS total_ordenes
FROM public.tenants t
LEFT JOIN public.orders o ON o.tenant_id = t.id
GROUP BY t.slug
ORDER BY t.slug;
```

---

## 6. Checklist de Despliegue a Producción (HTTPS)

### A. Hosting Frontend (Vercel recomendado — `vercel.json` ya configurado)
1. Subir el repositorio a GitHub/GitLab e importar en Vercel (o Netlify / Cloudflare Pages).
2. Configurar las **Environment Variables** en producción (ver [`.env.example`](file:///c:/proyectos2026/mursat-pos-multitenant/.env.example)):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - *(Opcional si se usa conciliación transferYA)*: `TRANSFERYA_SUPABASE_URL`, `TRANSFERYA_SUPABASE_SERVICE_ROLE_KEY`, `TRANSFERYA_MERCHANT_ID`.
3. Confirmar que las rutas SPA (`/login/:slug`, `/t/:slug`, `/superadmin`, `/admin/*`) respondan `200 OK` al recargar directamente (`vercel.json` ya redirige `/((?!api/).*)` a `/index.html`).

### B. Supabase Producción (`riktsmvtdjnzohnhmohv`)
1. En **Authentication → URL Configuration**:
   - **Site URL:** `https://tu-dominio-produccion.com`
   - **Redirect URLs:** agregar `https://tu-dominio-produccion.com/**`
2. Confirmar que el bucket `product-images` en **Storage** tenga acceso público de lectura para logos y fotos de productos en `/t/:slug`.
3. Verificar que la Edge Function `create-user` esté desplegada y activa en producción.

### C. Impresión en Equipos del Cliente
- **Impresora Térmica USB (Windows/Mac):** Configurar como impresora predeterminada del sistema, ajustar ancho 80mm / sin márgenes en el diálogo de impresión del navegador y probar **RET-04** + **RET-01**.
- **Impresora Térmica de Red Ethernet/Wi-Fi (Restaurantes/Cocina):** Ejecutar `print-proxy` en el PC de caja y validar con **Probar conexión** en `/admin/printers`.

---

## 7. Criterio de Aprobación Go-Live

El sistema queda **APROBADO PARA CLIENTES REALES** cuando:
- [ ] Todos los casos **ISO-01** a **ISO-08** pasan sin fuga ni cruce de información entre `divanas` y `bistro-prueba`.
- [ ] Las 3 consultas SQL de la Sección 5 devuelven `0` huérfanos y `0` cruces de `tenant_id`.
- [ ] El flujo completo **RET-01** a **RET-08** funciona bajo el dominio HTTPS definitivo (login por `/login/divanas`, venta con lector + recibo 80mm, catálogo `/t/divanas` y arqueo cerrado).
