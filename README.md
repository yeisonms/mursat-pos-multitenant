# Mursat POS — Plataforma SaaS Multi-Tenant

Plataforma unificada de Punto de Venta (POS), Inventario Híbrido (Recetas + Stock Directo / Código de Barras), Finanzas P&G, Impresión Térmica en Tiempo Real y Tienda en Línea por negocio (`/t/:slug`).

Soporta múltiples rubros en una sola base de código con datos 100% aislados por `tenant_id` y políticas RLS:
- **Retail (Cosméticos, Artículos para Fiesta, Misceláneas):** Lector láser de código de barras + `Enter`, SKU, descuento 1 a 1 con Costo Promedio Ponderado (CPP) y **Caja Rápida con cobro y cierre en 1 solo paso** (`usa_comandas_cocina = false`).
- **Restaurantes, Heladerías y Fruterías:** Mapa de mesas, comandas por impresora en tiempo real, recetas por producto y por modificador, control de mermas y domicilios.
- **Negocios Mixtos:** Combina recetas para productos preparados y descuento directo 1 a 1 para bebidas o mercancía empacada.

---

## Puesta en marcha del entorno Supabase "Multi-Tenant Core"

1. **Crear un proyecto limpio en Supabase** exclusivo para el entorno Multi-Tenant.
2. En el **SQL Editor** de Supabase, ejecutar en este orden exacto:
   - **Paso 1:** `schema_limpio_delicias_tueta.sql` (estructura base limpia de tablas, buckets e índices).
   - **Paso 2:** `02_multitenant_core_upgrade.sql` (tabla `tenants`, `tenant_id` con RLS estricta en las 28 tablas, numeración de órdenes por negocio, motor híbrido de inventario y RPC `onboard_new_tenant`).
3. Desplegar la Edge Function `create-user` en el nuevo proyecto Supabase (`supabase functions deploy create-user`) para habilitar la creación de empleados y administradores desde el panel.
4. Configurar `.env` (basado en `.env.example`) con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` del nuevo proyecto.
5. Ejecutar localmente:
   ```sh
   npm install
   npm run dev
   ```
6. **Primer inicio (Bootstrap Superadmin):**
   - Registra tu primer usuario en `/auth` (el trigger lo activa automáticamente como `admin` + `is_superadmin = true`).
   - El sistema te llevará a `/admin/tenants`, donde puedes crear tu primer cliente/negocio en 1 clic eligiendo su rubro (`Retail`, `Heladería`, `Restaurante` o `Mixto`).
   - Su tienda pública quedará activa inmediatamente en `/t/<slug>`.
