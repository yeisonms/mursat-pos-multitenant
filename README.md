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
   - **Paso 2:** `02_multitenant_core_upgrade.sql` (tabla `tenants`, `tenant_id` con RLS estricta en las 28 tablas, numeración de órdenes por negocio y motor híbrido de inventario).
   - **Paso 3:** `03_saas_superadmin_plans_themes.sql` (planes comerciales, temas visuales por cliente, Modo Soporte y RPCs de administración remota de usuarios desde `/superadmin`).
3. Desplegar la Edge Function `create-user` en el nuevo proyecto Supabase (`supabase functions deploy create-user`) para habilitar la creación de empleados y administradores desde el panel.
4. Configurar `.env` (basado en `.env.example`) con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` del nuevo proyecto.
5. Ejecutar localmente:
   ```sh
   npm install
   npm run dev
   ```
6. **Arquitectura de 3 Portales:**
   - **Consola Master Mursat Solutions (`/superadmin`):** Torre de control exclusiva para el Superadmin donde se gestionan negocios, planes (`Emprendedor`, `Profesional`, `Empresarial`), vencimientos, temas visuales, usuarios de cada tienda e invitaciones para WhatsApp.
   - **Portal Marca Blanca del Cliente (`/login/:slug`):** Enlace exclusivo por comercio (ej. `/login/divanas`) con su propio nombre, logo y paleta de marca.
   - **Catálogo Público / Pedidos en Línea (`/t/:slug`):** Tienda digital aislada para compradores finales (ej. `/t/divanas`).
