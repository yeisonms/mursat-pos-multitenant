# Guía Comercial y de Configuración — Landing Page **Muvendi**
*«Vende fácil. Controla todo»*

La landing comercial de **Muvendi** ya está integrada dentro de la plataforma con visuales 3D propios y sincronizada con los planes del sistema.

---

## 1. Cómo funciona el acceso y enrutamiento

| Ruta | Comportamiento |
| :--- | :--- |
| **`/` (raíz del dominio)** | Si el visitante **no tiene sesión**, muestra la **Landing Comercial de Muvendi**. Si **ya inició sesión** (tú como Superadmin o un empleado de tienda con la PWA instalada), lo lleva directo a su panel sin interrupciones. |
| **`/home`** | Muestra siempre la **Landing Comercial de Muvendi** (ideal para compartir en campañas de Instagram, Facebook, TikTok o WhatsApp, o previsualizarla aunque tengas sesión abierta). |
| **`/auth`** | Portal universal de inicio de sesión desde la landing (deja entrar a cualquier negocio con su correo y los lleva directo a su tienda). |
| **`/admin-muvendi`** | Acceso privado para guardar en tus favoritos e ingresar directo como Superadmin a `/superadmin`. |
| **`/login/<slug>`** | Portal marca blanca exclusivo de cada comercio (con su logo y paleta). |
| **`/t/<slug>`** | Tienda online pública 100% marca del comercio (instalable con su propio ícono). |

---

## 2. Qué debes personalizar en 2 minutos para vender en vivo

### A. Conectar tu WhatsApp comercial (botón «Solicitar Demo» y «Elegir Plan»)
Abre [`src/config/brand.ts`](src/config/brand.ts) y rellena `supportWhatsapp` (y opcionalmente `supportEmail`):

```ts
export const BRAND = {
  ...
  supportEmail: "hola@muvendi.app",
  supportWhatsapp: "3001234567", // ← Tu número comercial de Colombia (se formatea automático a +57)
  ...
} as const;
```

- Con ese dato configurado, **todos** los botones de la landing (*Solicitar Demo Gratis*, *Probar esta configuración* y *Elegir Plan Emprendedor / Profesional / Empresarial*) abrirán directamente WhatsApp con un mensaje prellenado indicando exactamente **qué plan o industria** eligió el prospecto y si cotizó pago **mensual o anual (-15%)**.

### B. Editar precios o beneficios de los planes (1 sola fuente de verdad)
Los precios y características de la landing se leen directamente desde `SAAS_PLANS` en [`src/lib/themes.ts`](src/lib/themes.ts#L125-L161):
- **Plan Esencial (Retail y Caja Rápida):** `$59.900 COP / mes` (`$159.000/trim` · `$575.000/año`)
- **Plan Pro (Más Popular — Restaurantes, Heladerías y Web):** `$89.900 COP / mes` (`$235.000/trim` · `$830.000/año`)
- **Plan Empresarial (Control Total y Alto Flujo):** `$159.900 COP / mes` (`$422.000/trim` · `$1.535.000/año`)

Si ajustas un precio o beneficio en `themes.ts`, se actualiza automáticamente **tanto en la Landing (`/home`) como en tu Consola Superadmin (`/superadmin`)**.

---

## 3. Estructura comercial de la Landing (`src/pages/LandingPage.tsx`)

1. **Barra de navegación fija** con el logotipo completo de Muvendi, accesos a secciones, botón *Iniciar Sesión* (`/auth`) y CTA principal *Solicitar Demo*.
2. **Hero 3D** (`/landing/hero-pos-3d.jpg`): propuesta de valor clara + insignias de compatibilidad (PC/Tablet/Celular, térmicas 80/58mm, Tienda QR, Multi-rol).
3. **Selector interactivo por industria:** *Tiendas & Retail*, *Restaurantes & Cafés*, *Heladerías & Fruterías* y *Negocios Mixtos*, mostrando exactamente qué módulos activa Muvendi en cada rubro.
4. **Dos bloques visuales 3D de alto impacto:**
   - **Tienda Online Marca Blanca + WhatsApp en 1 clic** (`/landing/store-qr-3d.jpg`).
   - **Caja, Créditos (Fiados), transferYA y P&G Real** (`/landing/finance-credits-3d.jpg`).
5. **Bento Grid de 8 módulos reales** de la plataforma.
6. **Cómo funciona en 3 pasos** (puesta en marcha el mismo día).
7. **Planes, switch Mensual / Anual (-15%) y Medios de Pago** (Nequi, Daviplata, Transferencia / Bancolombia, PSE / Wompi).
8. **Preguntas Frecuentes (FAQ)** en acordeón + **CTA de cierre** + **Footer**.

---

## 4. Diseño de referencia en Google Stitch
También quedó creado tu proyecto editable en **Google Stitch** (`Muvendi SaaS Landing Page`, ID `projects/6790169450845207810`), al cual puedes entrar desde `stitch.withgoogle.com` si deseas iterar futuras pantallas (por ejemplo, landing de campañas específicas por industria o página de precios extendida).
