# Playbook Oficial de Implementación y Venta en Masa — Muvendi POS

Este manual interno estandariza la instalación y entrega de **Muvendi** para pasar de capacitaciones presenciales de **2+ horas** a entregas virtuales repetibles de **35 minutos**, sin sacrificar calidad y delegando la capacitación diaria en las cápsulas de video dentro de la app (`/admin/guia`).

---

## 1. Regla de Oro: Implementación en 3 Niveles (no enseñes todo el Día 1)

Intentar explicar 12 módulos en una sola llamada abruma al cliente y genera soporte repetitivo al día siguiente. Divide cada entrega en 3 niveles:

- **Nivel 1 · Día 1 (En la llamada de 35 min):** Configuración general, catálogo con **Precio + Costo Unitario** (sin recetas todavía), abrir caja, vender (efectivo/transferencia/mixto), imprimir 80mm y cerrar arqueo. *Meta: el cliente factura hoy mismo.*
- **Nivel 2 · Días 2–5 (Con micro-videos de `/admin/guia`):** Gastos fijos en 1 clic, lectura de Rentabilidad (P&G), Clientes/Créditos, Tienda Online + QR y TransferYA.
- **Nivel 3 · Semana 2 (Solo si el cliente lo usa):** Insumos/Recetas/Escandallos, Proveedores/Cuentas por Pagar y Auditoría Kardex.

> **Ventaja clave:** Como Rentabilidad (P&G) ya usa `order_items.unit_cost` / `products.cost` cuando no hay receta, el dueño ve su ganancia neta real desde el Día 1 sin frenar la salida en vivo por armar escandallos.

---

## 2. Fase 0 — Pre-instalación Asincrónica (Antes de la llamada)

**No agendes la llamada de capacitación hasta tener la información del negocio.** Envía este mensaje por WhatsApp apenas el cliente cierre la compra:

### Plantilla WhatsApp — Solicitud de datos iniciales
```text
¡Bienvenido a Muvendi! 🎉 Para dejarte tu punto de venta 100% montado y hacer la entrega en 35 minutos, envíame por favor estos 4 puntos antes de nuestra llamada:

1️⃣ Logo de tu negocio (imagen cuadrada o PNG) y datos del recibo:
   • Nombre comercial y razón social / NIT
   • Dirección, teléfono/WhatsApp y mensaje de pie de tirilla (ej. "Gracias por su compra")

2️⃣ Lista de usuarios que usarán el sistema (Nombre, correo y rol: Administrador, Cajero, Mesero o Domiciliario).

3️⃣ Métodos de pago que recibes (ej. Efectivo, Nequi, Daviplata, Bancolombia, Datáfono, Crédito).

4️⃣ Tu catálogo de productos:
   • Te adjunto la Plantilla Excel Maestro (o envíame fotos/PDF de tu carta o lista de precios con el costo aproximado de cada producto).
   • Si vas a llenar el Excel, mira aquí exactamente qué va en cada columna (o abre "Excel Maestro (Columnas)" dentro de la Guía).
```

---

## 3. Fase 1 — Alistamiento Técnico en Superadmin (10 min tuyos antes de la llamada)

1. **Crear el comercio:**
   - Entra a `/superadmin` y crea el tenant (`onboard_new_tenant`), seleccionando el **Plan** y verificando exactamente los **módulos activos** en `active_modules` (Retail vs. Gastronomía, Mesas, Domicilios, Tienda Online, Créditos, Proveedores, TransferYA, Control Empresarial).
2. **Identidad visual y fiscal:**
   - Entra en Modo Soporte al negocio:
     - Sube el **logo**, elige paleta de color y completa **Configuración → General** (`restaurant_info`: nombre, NIT, dirección, teléfono, pie de recibo).
     - Activa o desactiva **Métodos de Pago** según lo que recibe el cliente.
3. **Equipo de trabajo:**
   - Crea las cuentas de cajeros, meseros y domiciliarios en **Configuración → Equipo** y valida permisos en **Permisos**.
4. **Cargar catálogo con Excel Maestro:**
   - Desde **Productos → Excel Maestro**, importa el archivo `.xlsx`:
     - *Retail:* hoja `3_Productos` con `SKU`, `Codigo_Barras`, `Nombre*`, `Categoria*`, `Precio*`, `Costo`, `Modo_Inventario = directo`, `Stock_Inicial`, `Stock_Minimo`.
     - *Gastronomía Día 1:* puedes importar `3_Productos` con `Precio*` y `Costo` (y dejar `1_Insumos` / `4_Recetas` para Semana 2 si el cliente tiene carta grande).
5. **Hardware e integraciones:**
   - *Impresora USB 80mm:* no requiere software extra; probar impresión desde navegador con márgenes en `Ninguno` y tamaño `80mm`.
   - *Impresora de red IP:* configurar carpeta `print-proxy` en el PC de caja y registrar la IP en **Configuración → Impresoras**.
   - *TransferYA:* configurar `transferya_merchant_id` en el tenant si contrató conciliación bancaria.
6. **Validar checklist interno:**
   - Abre `/admin/guia` en la tienda del cliente y confirma que la barra **Progreso de Puesta en Marcha** ya tenga listos los pasos de datos del negocio, catálogo, costos y equipo.

---

## 4. Fase 2 — Guion Cronometrado de Llamada de Entrega (35 min máximo)

Conéctate por Meet/Zoom compartiendo pantalla (idealmente que el cajero/dueño esté también frente a su PC o celular):

| Bloque | Minutos | Qué mostrar y hacer en vivo |
| :--- | :---: | :--- |
| **1. Recorrido y Catálogo** | `00 - 08` | Mostrar su tienda ya montada con su logo. Enseñar cómo editar un precio, un costo unitario o crear un producto nuevo (y dónde está el botón **Video** arriba a la derecha en cada pantalla). |
| **2. Operación de Caja Real** | `08 - 20` | 1) Ir a **Ventas → Arqueos → Abrir Caja** (base inicial).<br>2) Hacer **3 ventas de prueba** en POS/Mesas: una en **Efectivo** (mostrar billetes rápidos, devuelta y tirilla 80mm), una en **Transferencia** y una en **Pago Mixto** (o **Crédito**).<br>3) Mostrar **Cambiar Método de Pago** en Ventas si el cajero se equivoca. |
| **3. Cierre y Rentabilidad** | `20 - 30` | 1) Hacer **Cerrar Caja** en Arqueos.<br>2) Ir a **Gastos → Plantilla Gastos Fijos** (mostrar carga de Arriendo y Nómina en 1 clic).<br>3) Abrir **Ventas → Rentabilidad (P&G)** para que vea sus 3 ventas de prueba reflejando costo unitario y ganancia neta real. |
| **4. Tienda Online y Autogestión** | `30 - 35` | Mostrar enlace público `/t/<slug>` / QR. Entrar a **Guía (`/admin/guia`)**, enseñar el filtro por rol y enviarle el enlace de capacitación de Cajeros/Meseros por WhatsApp para su equipo. |

---

## 5. Fase 3 — Formateo en Limpio y Go-Live (2 min al terminar la llamada)

Después de hacer las ventas de demostración, deja la tienda lista para facturar en limpio sin borrar su catálogo ni configuraciones:

1. Abre el **SQL Editor de Supabase** y pega [`reset_tienda_por_tenant.sql`](reset_tienda_por_tenant.sql).
2. Identifica la tienda llenando **uno solo** de los selectores (usa comillas simples):
   ```sql
   v_tenant_slug TEXT := 'slug-del-cliente';
   ```
3. Verifica que `v_borrar_catalogo := false;` (para conservar productos, precios, costos, categorías, recetas e insumos).
4. **Paso seguro:** ejecuta con `v_confirmar_formateo := false;` (sin seleccionar texto) para confirmar que detectó la tienda correcta.
5. **Ejecución real:** cambia a `v_confirmar_formateo := true;` y pulsa **Run**.
   - Borra las ventas de prueba, arqueos, gastos de prueba, créditos, facturas y Kardex.
   - Libera todas las mesas y reinicia el consecutivo de órdenes a **`#1`**.
   - Conserva nombre, logo, tema, plan, usuarios, productos, precios, costos e impresoras.

### Plantilla WhatsApp — Kit de Bienvenida Post-Entrega
```text
¡Listo, [Nombre]! Tu sistema [Nombre Negocio] ya quedó formateado en limpio para arrancar desde la orden #1 🚀

🔗 Ingreso al POS: https://tu-dominio.com/login/[slug]
🛒 Tu Tienda Online: https://tu-dominio.com/t/[slug]
👤 Usuario Administrador: [correo]

📖 Centro de Capacitación y Videos dentro del sistema:
• Guía para ti (Administrador): https://tu-dominio.com/admin/guia?rol=admin
• Guía corta para tus Cajeros (compártesela por aquí): https://tu-dominio.com/admin/guia?rol=cajero
• Diccionario del Excel Maestro: https://tu-dominio.com/admin/guia?tab=excel

Cualquier duda nueva de un empleado, solo reenvíale su enlace de Guía por rol para que vea los videos de 3 minutos. ¡Muchos éxitos en ventas!
```

---

## 6. Guía de Producción de las 12 Cápsulas de Video (2 a 4 min c/u)

Graba cápsulas cortas e independientes (con OBS o Loom, resolución 1080p, zoom al 110%–125% para que se lea bien en celular). Súbelas a YouTube como **Ocultas (Unlisted)** y pega cada enlace en `src/config/guideVideos.ts`:

| # | `id` en `guideVideos.ts` | Título de la cápsula | Duración | Qué mostrar obligatoriamente |
| :-: | :--- | :--- | :---: | :--- |
| 1 | `configuracion` | Configuración inicial, equipo e impresora 80mm | 3:00 | Datos del recibo, logo, activar/desactivar medios de pago, crear un cajero y prueba de impresora. |
| 2 | `excel-maestro` | Cómo llenar y subir el Excel Maestro | 4:00 | Descarga de plantilla, explicar columnas obligatorias (`*`), `Modo_Inventario`, vista previa y botón Importar. |
| 3 | `productos` | Productos, precios, costos y códigos de barras | 3:00 | Crear categoría, pasar pistola de barras, llenar Precio + Costo Unitario y ver margen calculado. |
| 4 | `caja-pos` | Abrir caja, vender, Pago Mixto y tirilla 80mm | 3:00 | Abrir caja con base, escanear/agregar productos, billetes rápidos, activar Pago Mixto e imprimir tirilla. |
| 5 | `mesas` | Mesas, comandas a cocina y dividir cuenta | 3:00 | Abrir mesa, enviar comanda, usar **Dividir Cuenta** y cobrar mesa completa. |
| 6 | `domicilios-web` | Domicilios, repartidores y Tienda Online | 3:00 | Activar `/t/<slug>`, hacer pedido web de prueba, aceptarlo, asignar domiciliario y liquidar recaudo. |
| 7 | `ventas-arqueos` | Ventas, cambio de método de pago y cierre | 4:00 | Filtrar ventas, reimprimir recibo, usar **Cambiar Método de Pago** con motivo y hacer **Cerrar Caja**. |
| 8 | `transferya` | Conciliación de transferencias (TransferYA) | 2:00 | *(Ya configurado por defecto con `TRANSFERYA_VIDEO_ID`)* Cruce 1 a 1 de Nequi/banco. |
| 9 | `gastos-rentabilidad` | Gastos fijos en 1 clic y Rentabilidad (P&G) | 4:00 | Gasto de caja vs. banco, **Plantilla Gastos Fijos**, lectura del P&G, Punto de Equilibrio y Excel. |
| 10 | `clientes-creditos` | Clientes, ventas a crédito y abonos | 3:00 | Cobrar venta a Crédito, ver saldo del cliente, registrar un abono a caja y enviar cobro por WhatsApp. |
| 11 | `proveedores` | Proveedores, facturas con stock y cuentas por pagar | 4:00 | Buscar quién surte un producto, cargar factura sumando stock/CPP y registrar abono por vencer. |
| 12 | `insumos-recetas` | Insumos, Recetas/Escandallos, CPP y Mermas | 4:00 | Crear insumo en gramos/und, armar receta por canal (`all` vs `llevar_domicilio`), compra CPP y merma. |

### Cómo activar un video recién grabado (10 segundos)
1. Abre [`src/config/guideVideos.ts`](src/config/guideVideos.ts).
2. Busca el bloque del tema (por ejemplo `productos`) y pega el enlace de YouTube en `youtubeId`:
   ```ts
   productos: {
     ...
     youtubeId: "https://youtu.be/TU_ID_AQUI",
   },
   ```
3. Haz commit y `git push origin main`: el reproductor aparecerá automáticamente tanto en `/admin/guia` como en el botón **Video** de la barra superior de ese módulo.
