# Guía de Insumos y Ejecución — Fase 4 (Landing Comercial Muvendi)

Este documento reúne **exactamente qué consiste la Fase 4**, qué capturas, video, tienda demo e IDs debes preparar, **cómo sacar cada uno paso a paso** y la **plantilla lista para copiar y pegar** cuando quieras que la implementemos en `https://muvendi.app`.

---

## 1. ¿En qué consiste la Fase 4?

Con las Fases 1, 2 y 3 ya construimos toda la arquitectura persuasiva de la landing (paleta azul noche + azul eléctrico + turquesa, Hero con simulador POS interactivo, industrias demostrativas, 3 pilares, Bento Grid, sección de confianza, planes con comparador y recomendador, 10 FAQs y footer corporativo legal).

La **Fase 4** cierra el círculo comercial con **4 piezas del mundo real** que ninguna ilustración reemplaza:
1. **Evidencia real del aplicativo:** capturas reales de Muvendi operando + un video corto de 45–60 segundos mostrando el POS en acción.
2. **Tienda Online Demo navegable + QR real escaneable:** para que cualquier comerciante escanee el QR desde su celular en la landing y viva la experiencia exacta que tendrán sus clientes.
3. **Analítica y medición de conversiones (GA4 + Meta Pixel opcional):** para saber cuántas personas entran, qué plan miran, quién usa el simulador/recomendador y cuántos hacen clic en **Solicitar demo por WhatsApp**.
4. **Verificación técnica de velocidad, SEO y responsive:** validación final de tiempos de carga (LCP/INP/CLS), peso de imágenes (WebP) y comportamiento móvil.

---

## 2. Capturas reales que debes sacar (6 pantallas clave)

### Consejos antes de tomar las capturas
- **Resolución recomendada:** ventana de navegador a **1440×900** (o pantalla completa `F11` en portátil Full HD), zoom al **100%**.
- **Limpieza visual:** oculta la barra de marcadores (`Ctrl + Shift + B`), usa datos ordenados y realistas (evita nombres como `"PRUEBA 123"` o `"TINTE"` sin imagen; ideal usar productos con nombres claros y precios reales).
- **No muestres datos privados reales** de clientes o teléfonos personales (usa nombres ficticios como *Daniela Castro*, *Carlos Gómez*).
- **Formato:** PNG o JPG de buena calidad (yo los convierto/optimizo a `.webp` liviano al integrarlos en `public/landing/real/`).

### Lista exacta de las 6 capturas

| # | Archivo sugerido | Qué pantalla abrir en Muvendi | Qué debe verse claramente | Dónde irá en la landing |
|---|---|---|---|---|
| **1** | `captura-retail-pos.png` | **Aura Cosméticos** → `/restaurant/counter` (Caja Rápida) | Barra de lector de código de barras, tarjetas de productos con `Stock: X`, 2–3 productos en el carrito y botón **Cobrar y Cerrar Venta**. | Pestaña **Tiendas & Retail** (Sección Industrias) |
| **2** | `captura-restaurante-mesas.png` | **Negocio Restaurante/Heladería** → `/restaurant/tables` (Mapa de Mesas) | Varias mesas (unas libres y 2–3 ocupadas con monto en `$`), ideal con un pedido abierto al lado. | Pestaña **Restaurantes & Cafés** (Sección Industrias) |
| **3** | `captura-heladeria-recetas.png` | **Heladería** → `/admin/recetas` o `/admin/insumos` | Un producto con su receta (bolas, fruta, vaso/empaque) mostrando el costo calculado y margen, o el Kardex de insumos con stock. | Pestaña **Heladerías & Fruterías** + Pilar **Inventario Inteligente** |
| **4** | `captura-tienda-qr.png` | **Tienda Demo pública** → `/t/<slug-demo>` abierta en **vista móvil** (o celular real) | Logo del comercio demo, categorías, productos con foto y precio, y botón del carrito con 1–2 productos. | Pilar **Tienda Online con QR** |
| **5** | `captura-finanzas-creditos.png` | `/admin/sales` (pestaña Rentabilidad P&G / Arqueo) **o** `/admin/credits` | Ventas del día/mes, utilidad neta y/o cartera de clientes fiados con botón WhatsApp. | Pilar **Finanzas, Fiados y Proveedores** |
| **6** | `captura-proveedores.png` *(opcional, muy potente)* | `/admin/suppliers` (Directorio con búsqueda `"lociones"` o Cuentas por Pagar con semáforo) | Semáforo de facturas (Total por pagar, Vencidas, Próximas, Al día) o ficha de proveedor. | Pilar **Finanzas / Inventario** |

> **Dónde guardarlas cuando las saques:** puedes subirlas directamente en el chat o guardarlas en `c:\proyectos2026\mursat-pos-multitenant\public\landing\real\` con esos nombres y avisarme.

---

## 3. Guion para el Video Demo Real (45 a 60 segundos)

**Formato recomendado:**
- Grabar pantalla con **OBS Studio**, **Loom** o **Clipchamp** (incluido en Windows 11) en **1920×1080 (16:9)**.
- **Duración ideal:** 45–60 segundos (los comerciantes no ven videos de 5 minutos en una landing).
- **Con o sin voz:** puedes grabarlo con voz clara usando el guion abajo, o **solo video rápido y limpio** (yo le puedo montar subtítulos/etiquetas o incrustarlo desde YouTube/MP4 optimizado).
- **Dónde alojarlo:**
  - *Opción A (Recomendada — cero peso en Vercel):* subirlo a tu canal de **YouTube** como **Público** u **Oculto (No listado)** y pasarme el link `https://youtu.be/...`. Lo incrustamos con carga diferida (*facade*) para que no afecte la velocidad de la página.
  - *Opción B (Auto-reproducción silenciosa tipo loop):* un `.mp4` corto (20–30 s sin audio, < 4 MB) guardado en `public/landing/demo-muvendi.mp4`.

### Guion segundo a segundo (55 segundos)

| Tiempo | Qué mostrar en pantalla | Texto sugerido (locución o subtítulo) |
|---|---|---|
| **0:00 – 0:06** | Pantalla de **Caja Rápida** (`/restaurant/counter`) en Aura Cosméticos. | *"¿Pierdes tiempo cuadrando caja, revisando inventario o buscando quién te debe? Conoce Muvendi."* |
| **0:06 – 0:18** | Escaneas o seleccionas 2 productos, haces clic en **Cobrar y Cerrar Venta**, eliges pago mixto (`Efectivo + Nequi`) y confirmas. | *"Vendes en segundos: escaneas con código de barras o tocas el producto, cobras en efectivo, Nequi o a crédito, y tu inventario se descuenta automáticamente."* |
| **0:18 – 0:28** | Muestras brevemente `/admin/products` (el stock actualizado + campana de stock bajo arriba) o `/admin/suppliers` (semáforo de proveedores). | *"Siempre sabes cuántas unidades quedan, qué está por agotarse y cuánto le debes a tus proveedores."* |
| **0:28 – 0:40** | Muestras la **Tienda Online** (`/t/<slug>`) en celular/ventana móvil haciendo un pedido rápido y la alerta llegando al POS con botón WhatsApp. | *"Además, tus clientes pueden pedirte 24/7 desde tu propia tienda online con código QR y tu marca, sin pagar comisiones."* |
| **0:40 – 0:50** | Abres **Ventas / Rentabilidad (P&G)** y **Créditos (fiados)** mostrando la utilidad real y el arqueo cuadrado. | *"Al final del día, ves tu arqueo cuadrado al peso, tus fiados y tu ganancia real."* |
| **0:50 – 0:55** | Cierre limpio con el logo de **Muvendi** (`muvendi.app`). | *"Muvendi: vende fácil, controla todo. Solicita tu demo gratis hoy."* |

---

## 4. Definir la Tienda Online Demo pública (`/t/:slug`)

En la landing vamos a poner un botón **"Probar tienda demo en vivo"** y un **código QR real escaneable** (generado automáticamente con la URL de tu tienda demo).

### ¿Qué tienda te conviene dejar como Demo?
Tienes dos caminos excelentes (elige el que prefieras):

1. **Opción 1 (Recomendada): Usar `Aura Cosméticos` (o clonar un negocio llamado `Aura Cosméticos Demo`):**
   - **Slug sugerido:** `/t/aura-demo` (o el slug actual que ya tiene Aura Cosméticos).
   - **Por qué conviene:** ya tienes productos creados, es súper visual para tiendas retail y no ensucia la operación de ninguna heladería real en producción.
   - **Ajustes rápidos que debes hacerle en el panel antes de publicarla en la landing:**
     - Subirle fotos bonitas al menos a **6–8 productos** (sin productos `"Sin imagen"` en las primeras posiciones).
     - Dejarle **stock positivo** (ej. `20 und` en cada producto) para que no salga "Agotado" al visitante.
     - Configurarle un **horario amplio** (ej. `00:00 – 23:59` todos los días) para que siempre aparezca el badge verde **"Abierto"** sin importar a qué hora entre un prospecto.
     - En la descripción del negocio poner: *"Tienda de demostración interactiva de Muvendi — Explora cómo verán tus clientes tu catálogo con tu marca."*
     - En el WhatsApp del local dejar tu número comercial (`3144886484`) para que si alguien prueba hacer un pedido demo, ¡te llegue directo a ti como lead caliente!

2. **Opción 2: Crear 2 demos (Retail + Heladería/Restaurante):**
   - Por ejemplo `/t/aura-demo` para tiendas y `/t/heladeria-demo` para alimentos. Podemos enlazar la principal en el Pilar 1 y la correspondiente en cada pestaña de Industrias.

> **Dato que debes pasarme:** el **`slug` exacto** de la tienda demo que quieras exponer (ejemplo: `aura-cosmeticos` o `aura-demo`).

---

## 5. Cómo sacar los IDs de Analítica y Pauta (GA4 y Meta Pixel)

### A. Google Analytics 4 (GRATIS — muy recomendado desde el día 1)
Sirve para ver cuántas visitas recibe `muvendi.app`, desde qué ciudad llegan, si entran desde celular o PC y **cuántas personas hacen clic en "Solicitar demo"**.

**Pasos para obtener tu Measurement ID (`G-XXXXXXXXXX`):**
1. Entra a [https://analytics.google.com](https://analytics.google.com) con tu cuenta de Google (`mursatsolutions@gmail.com`).
2. Clic en **Empezar a medir** (o **Administrar** → **Crear → Propiedad**).
3. Nombre de la cuenta: `MurSat Solutions` · Nombre de la propiedad: `Muvendi Web` · País: `Colombia` · Zona horaria: `GMT-5 Bogotá` · Moneda: `Peso colombiano (COP)`.
4. Elige plataforma **Web**.
5. URL del sitio web: `https://muvendi.app` · Nombre del flujo: `Muvendi Landing`.
6. Copia el **ID de medición**, que tiene este formato: **`G-XXXXXXXXXX`**.

**Eventos de conversión que yo configuraré automáticamente en código al pasármelo:**
- `generate_lead` / `click_demo_whatsapp` (con etiqueta del plan y ciclo elegido)
- `demo_pos_checkout` (cuando alguien prueba cobrar en el simulador del Hero)
- `plan_recommender_used` (qué industria y plan recomendó)
- `open_demo_store` (cuando alguien abre la tienda demo `/t/:slug`)
- `view_comparison_table` (interés alto en precios)

### B. Meta Pixel (Facebook / Instagram Ads — solo si vas a pautar en redes)
Si vas a lanzar anuncios en Instagram o Facebook para vender Muvendi:
1. Entra a [https://business.facebook.com/events_manager](https://business.facebook.com/events_manager).
2. Clic en **Conectar orígenes de datos** → **Web** → **Meta Pixel**.
3. Nombre del píxel: `Muvendi Pixel` · URL: `https://muvendi.app`.
4. Copia el **ID del conjunto de datos / Píxel** (es un número de 15–16 dígitos, ej. `123456789012345`).
5. Yo integro el script del píxel con los eventos `PageView`, `Lead` (al pedir demo por WhatsApp) y `ViewContent` (al revisar planes).

### C. Google Search Console (ya lo verificaste ✅)
En la Fase 4 también validaremos el sitemap en producción (`https://muvendi.app/sitemap.xml`) y los metadatos Open Graph (`og:image`, título y descripción para que al compartir `muvendi.app` por WhatsApp salga con tarjeta visual impecable).

---

## 6. (Opcional) Casos Piloto / Testimonios Reales

Siguiendo la recomendación de honestidad comercial, **no vamos a inventar testimonios**. Si ya tienes 1 a 3 negocios piloto usando el sistema (por ejemplo tu heladería o los primeros comercios en prueba) y te autorizan aparecer en la landing, pídales solo esto:
1. **Nombre del negocio y ciudad** (ej. *La Sinvergüencería · Armenia*).
2. **Nombre y cargo** de quien habla (ej. *Propietaria / Administrador*).
3. **1 frase real (2–3 líneas)** respondiendo: *"¿Qué era lo más difícil antes y qué te resolvió el sistema en el día a día?"*
4. **Foto real** (del local, mostrador o logo autorizado).

Si prefieres lanzarla primero sin testimonios y sumarlos después, no hay problema: la sección de confianza ya quedó sólida con el respaldo de MurSat Solutions.

---

## 7. Plantilla lista para pasarme cuando tengas tus insumos

Copia este bloque, llena lo que ya tengas (no tienes que tener todo al tiempo; podemos ir activando lo que tengas listo) y pégalo en el chat:

```text
INSUMOS FASE 4 — MUVENDI

1. Tienda Online Demo pública:
   - Slug principal: /t/aura-cosmeticos____________________
   - (Opcional) Segundo slug: /t/______________________

2. Capturas reales:
   - ¿Ya las subiste al chat o a public/landing/real/? [ Sí]

3. Video demo:
   - Enlace de YouTube o ruta del MP4: ______________________
   - (Si aún no está grabado, escribir: "Pendiente")

4. Analítica y Pauta:
   - Google Analytics 4 (G-XXXXXXXXXX): ______________________
   - Meta Pixel ID (opcional): ______________________
   - Google Ads ID (opcional): ______________________

5. Casos piloto / testimonios (opcional):
   - Negocio 1 / Ciudad / Frase: ______________________
   - Negocio 2 / Ciudad / Frase: ______________________

6. Imagen para compartir link por WhatsApp (og:image):
   - ¿Quieres que generemos una tarjeta oficial 1200×630 de Muvendi para que al compartir muvendi.app por WhatsApp se vea profesional? [ Sí / No ]
```
