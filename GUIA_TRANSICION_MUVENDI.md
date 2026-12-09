# Guía Paso a Paso — Transición Completa a **Muvendi**
*«Vende fácil. Controla todo»*

Todo el código fuente, los íconos oficiales y las pantallas del sistema ya quedaron unificados bajo la marca **Muvendi**. Esta guía resume exactamente lo que te falta configurar en **Vercel**, **Supabase**, **Resend** y **Usuarios** para dejar la plataforma 100% operativa con el nuevo nombre y dominio.

---

## Paso 1 — Publicar los cambios actuales y refrescar la app instalada (PWA)

1. Sube los cambios al repositorio (`git add .`, `git commit`, `git push`) para que Vercel compile y publique automáticamente.
2. Verifica que ya hayas ejecutado en **Supabase → SQL Editor** la migración [`06_customers_credits_multitenant.sql`](06_customers_credits_multitenant.sql).
3. Si ya tenías instalada la app (PWA) en tu computador o celular con el ícono viejo:
   - **Desinstala** la app instalada anterior (clic derecho en el ícono / menú `⋮` de la ventana → *Desinstalar*).
   - Abre la web en Chrome/Edge, haz una recarga forzada (`Ctrl + Shift + R` / `Ctrl + F5`) y vuelve a pulsar **Instalar aplicación** para que Windows/Android tome el nuevo nombre **Muvendi** y el isotipo azul oficial.

---

## Paso 2 — Asociar el nuevo dominio de **Muvendi** en Vercel

Cuando compres tu dominio (por ejemplo `muvendi.com`, `app.muvendi.com` o `pos.muvendi.co`):

1. Entra a **Vercel → Tu Proyecto → Settings → Domains**.
2. Agrega el dominio principal elegido (ejemplo recomendado: `app.muvendi.com` o `pos.muvendi.com`).
3. En tu proveedor de DNS (Cloudflare, Namecheap, GoDaddy, Hostinger, etc.), crea el registro **CNAME** o **A** que te indique Vercel (normalmente `CNAME` `app` → `cname.vercel-dns.com`).
4. *(Muy importante para no perder enlaces ya entregados)*:
   - **No elimines** `pos.mursatsolutions.com` de golpe si ya hay comercios usándolo.
   - En Vercel, puedes dejar `app.muvendi.com` como **Primary Domain** y configurar `pos.mursatsolutions.com` con **Redirect 301 → `app.muvendi.com`** para que cualquier QR o enlace antiguo redirija automáticamente al nuevo dominio.

---

## Paso 3 — Actualizar URLs en **Supabase Authentication**

Para que los correos de **«¿Olvidaste tu contraseña?»** y las sesiones apunten al dominio nuevo sin error:

1. Entra a **Supabase Dashboard → Authentication → URL Configuration**.
2. Actualiza **Site URL** al nuevo dominio principal:
   - Ejemplo: `https://app.muvendi.com`
3. En **Redirect URLs**, asegúrate de tener agregadas (una por línea):
   - `https://app.muvendi.com/**`
   - `https://app.muvendi.com/reset-password`
   - `https://pos.mursatsolutions.com/**` *(conservarla mientras migran los comercios)*
   - `http://localhost:8080/**` *(para pruebas locales)*

> **Nota:** El código de recuperación de contraseña ([`passwordRecovery.ts`](src/lib/passwordRecovery.ts)) detecta el dominio actual con `window.location.origin`, así que no requiere cambios en código cuando cambies de dominio.

---

## Paso 4 — Configurar los correos salientes con marca **Muvendi** (Resend + Supabase)

### Opción A — Inmediata (hoy mismo, sin costo adicional)
Aunque sigas usando el dominio que ya verificaste en **Resend**:
1. Entra a **Supabase → Authentication → SMTP Settings**.
2. Cambia **Sender Name** a **`Muvendi`** (manteniendo tu mismo `Sender email` verificado en Resend para no tener que pagar otro dominio/plan).
3. Entra a **Supabase → Authentication → Emails → Reset Password** y actualiza el asunto y cuerpo HTML:
   - **Subject:** `Restablece tu contraseña en Muvendi`
   - **Texto sugerido:** cambia cualquier mención anterior por **Muvendi — Vende fácil. Controla todo**.

### Opción B — Cuando tengas dominio propio de Muvendi
1. En **Resend → Domains**, verifica tu dominio de Muvendi (el plan gratuito de Resend incluye 1 dominio verificado; si ya alcanzaste el límite con el dominio anterior, reemplázalo por el nuevo o usa otra cuenta gratuita de Resend para el nuevo dominio).
2. Crea los registros DNS (`DKIM` y `SPF`) en tu proveedor de dominio hasta que Resend marque **Verified**.
3. En **Supabase → Authentication → SMTP Settings**, actualiza:
   - **Sender email:** `noreply@tudominiomuvendi.com` (o `soporte@tudominiomuvendi.com`)
   - **Sender name:** `Muvendi`
   - **Password (API Key):** la API Key de Resend asociada a ese dominio.

---

## Paso 5 — Cómo funcionan las asociaciones **Usuario ↔ Negocio ↔ Consola**

La plataforma distingue automáticamente a dónde enviar a cada persona al iniciar sesión:

| Tipo de usuario | Cómo está en `profiles` | URL recomendada de ingreso | A dónde lo lleva |
| :--- | :--- | :--- | :--- |
| **Dueño de plataforma (Tú)** | `is_superadmin = true`, `tenant_id = null` | `https://tudominio/auth` | Consola SaaS **Muvendi** (`/superadmin`) |
| **Admin / Cajero / Mesero / Domiciliario de un negocio** | `is_superadmin = false`, `tenant_id = <ID del negocio>` | `https://tudominio/login/<slug>` *(con logo y color del local)* **o** `https://tudominio/auth` | Directo al módulo asignado a su rol dentro de su negocio (`/admin/...` o `/restaurant/...`) |
| **Cliente final (comprador)** | Sin cuenta (`anon`) | `https://tudominio/t/<slug>` | Tienda pública 100% marca blanca del comercio (y se instala en el celular con el nombre/logo del comercio) |

### Checklist rápido para crear y asociar usuarios correctamente
1. **Nunca crees usuarios finales desde la base de Supabase Auth a mano** porque quedarían sin `tenant_id` ni rol.
2. Créalos siempre desde **Consola Muvendi (`/superadmin`) → Gestionar negocio → Pestaña «Usuarios»**:
   - Allí se asigna automáticamente su `tenant_id` y su rol (`admin`, `subadmin`, `cajero`, `mesero`, `domiciliario`).
3. En la pestaña **«Enviar Acceso»** dentro de `/superadmin → Gestionar`, copia o envía por WhatsApp las credenciales:
   - El enlace ya sale automáticamente con el nombre **Muvendi** y el slug exclusivo del comercio (`/login/<slug>`).
4. **Si un comercio necesita el módulo de Clientes o Créditos:**
   - En `/superadmin → Gestionar → Módulos y Tema`, activa **Directorio y Gestión de Clientes** y/o **Créditos y Cartera (Fiados y Abonos)** y guarda.
   - Si ingresas en **Modo Soporte** a un comercio, también puedes activarlo directo desde `/admin/payment-methods` o `/admin/settings`.

---

## Paso 6 — Checklist de prueba final tras conectar dominio y correo

- [ ] Entrar a `/auth`: se ve el logo completo **Muvendi · Vende fácil. Controla todo** sin rastro del nombre anterior.
- [ ] Iniciar sesión con tu cuenta Superadmin: la barra superior muestra el isotipo azul **Muvendi** y **Consola Central Multi-Negocio**.
- [ ] Entrar en **Modo Soporte** a un negocio: el cintillo superior dice **Modo Soporte Muvendi** y **Volver a Consola Muvendi**.
- [ ] Probar **«¿Olvidaste tu contraseña?»** en `/login/<slug>`: llega el correo firmado por **Muvendi**, abre `/reset-password?slug=<slug>` y al guardar redirige al login del negocio sin errores.
- [ ] Abrir `/t/<slug>` en el celular: al instalar / agregar a inicio toma el **nombre y logo del comercio**, no el de Muvendi.
- [ ] Abrir `/auth` o `/restaurant/counter` en Chrome PC: al instalar como app toma el **ícono azul de Muvendi**.
