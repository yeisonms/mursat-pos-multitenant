# Guía para Replicar **Cambio de Método de Pago** en *Sinver* y *Las Delicias de Tueta*

Esta guía resume exactamente qué archivos copiar y qué adaptar para llevar esta misma funcionalidad a tus otros dos proyectos **sin migraciones SQL**.

---

## 1. Qué se afecta al cambiar el método de pago (por qué NO basta con cambiar `orders.payment_method`)

Cuando cambias una venta de **Transferencia → Efectivo** (o viceversa / **Pago Mixto**), el flujo toca **5 puntos en cascada**:
1. **`payments`:** Es la fuente real que usa **Arqueos de Caja** para calcular efectivo físico en gaveta vs. transferencias/créditos. Hay que reemplazar las filas de `payments` de ese `order_id` **conservando exactamente el `cash_register_id` original**.
2. **`orders`:** Se actualiza `payment_method` y se anexa la traza auditable en `general_notes` (`[Cambio pago fecha por usuario: Anterior → Nuevo | Motivo: ...]`).
3. **`cash_registers.difference`:** Si el arqueo de ese turno **ya estaba cerrado (`status = 'closed'`)**, se recalculan los pagos/gastos reales de esa caja y se actualiza `difference` automáticamente. Si sigue abierto, se recalcula solo en vivo.
4. **`transfer_reconciliations` (transferYA):** Si el proyecto usa `transferYA`, se elimina el cruce anterior por `order_id` para liberar la notificación bancaria o quitar un cruce obsoleto.
5. **`credit_transactions` (solo si el proyecto maneja fiados):** Si pasa de Crédito a Efectivo/Transferencia se borra el cargo (`voidOrderCreditCharges`), y si pasa a Crédito se exige cliente y se crea el cargo (`recordOrderCreditCharge`).

---

## 2. Archivos de referencia en Muvendi (para copiar/adaptar)

1. **`src/lib/paymentAdjustment.ts`** — Validación, notas de auditoría y función `applyOrderPaymentMethodChange(...)`.
2. **`src/components/restaurant/ChangePaymentMethodDialog.tsx`** — Modal de UI con modo **Pago Único**, **Pago Mixto (2 medios)** y motivo obligatorio.
3. **`src/pages/restaurant/SalesTab.tsx`** — Botón **"Cambiar Método de Pago"** en el panel de detalle (solo para roles `admin` / `subadmin` en ventas `cerrado` o `entregado`), inclusión de `cash_register_id` en la query de `payments`, **cálculo de KPIs y filtro por medio de pago usando las filas reales de `payments`** (para que los pagos mixtos se dividan correctamente entre Efectivo / Transferencia / Crédito igual que en Arqueos) y pase de `paymentsByOrderId` al exportador de Excel.
4. **`src/lib/salesExport.ts`** — Función `computeSalesPaymentBreakdown(orders, paymentsByOrderId)` para calcular el desglose real en KPIs y en la hoja `Resumen_Ventas` del Excel incluso cuando una venta tiene **Pago Mixto** (`Mixto (Efectivo + Transferencia)`).
5. **`src/test/paymentAdjustment.test.ts` y `src/test/salesExport.test.ts`** — Pruebas unitarias incluyendo el caso mixto (`24k + 24k + 48k mixto = 48k Efectivo / 48k Transferencia`).

---

## 2b. Bug importante a corregir también en *Sinver* y *Las Delicias de Tueta* (Pagos Mixtos en Ventas)

Si en *Sinver* o *Las Delicias de Tueta* los KPIs de **Ventas (`SalesTab.tsx`)** y **Exportar Excel (`salesExport.ts`)** todavía clasifican `orders.payment_method` en lugar de leer las filas de `payments`, ocurrirá este error:
- Si el texto guardado es `"Mixto (Efectivo + Transferencia)"`, `classifyPaymentMethod(...)` ve primero la palabra `"efectivo"` y suma **el 100% del pedido a Efectivo** en la pestaña *Ventas* (aunque en *Arqueos* sí sume 50%/50% porque *Arqueos* ya lee `payments`).
- **Solución obligatoria al replicar en los otros 2 proyectos:**
  1. Copiar `computeSalesPaymentBreakdown` de `src/lib/salesExport.ts` (y el parámetro opcional `paymentsByOrderId` en `buildSalesExportData`).
  2. En `SalesTab.tsx`, consultar `payments` para las órdenes visibles (`order_id, method, amount`), agrupar en `paymentsByOrderId`, usar `computeSalesPaymentBreakdown(filtered, paymentsByOrderId)` en `kpis` y filtrar por `paymentsByOrderId` cuando el usuario seleccione un medio de pago específico.
  3. Invalidar también esa query de pagos al guardar en `ChangePaymentMethodDialog.tsx` y al anular en `SalesTab.tsx`.

---

## 3. Adaptaciones puntuales para *Sinver* y *Las Delicias de Tueta*

### En *Sinver* (proyecto single-tenant con módulo de Créditos + transferYA)
- **Sin `tenant_id`:** Al copiar `paymentAdjustment.ts` y `ChangePaymentMethodDialog.tsx`, elimina los filtros/parámetros `.eq("tenant_id", ...)` si esas tablas en *Sinver* no tienen columna `tenant_id`, y quita `useAuth().hasModule(...)` si *Sinver* siempre tiene `usa_creditos` activo.
- **`credits` / `transferYA`:** Ambos ya existen en *Sinver* (`credit_transactions` y `transfer_reconciliations`), así que deja los pasos 4 y 5 tal cual.
- **Permisos:** Verifica que el rol administrador en *Sinver* coincida (`role === "admin" || role === "subadmin"`).

### En *Las Delicias de Tueta* (proyecto single-tenant de heladería)
- **Sin `tenant_id` y sin `usa_creditos`:** Si *Las Delicias de Tueta* no tiene módulo de Créditos ni `CustomerCombobox`, simplifica:
  - En `ChangePaymentMethodDialog.tsx`: quita `CustomerCombobox` y `useCustomers`, y deja `availableMethods` sin `"Crédito"`.
  - En `paymentAdjustment.ts`: omite las llamadas a `voidOrderCreditCharges` / `recordOrderCreditCharge` si `creditUtils.ts` no existe en ese repo (la limpieza de `transfer_reconciliations` ya ignora automáticamente si la tabla no existe gracias a `isMissingTransferReconcileTable`).
- **Arqueos y `payments`:** Revisa que `cashRegister.ts` en Tueta tenga `computeCashRegisterBreakdown` y `computeCashDifference`; si la lógica de arqueo tiene otro nombre en ese repo, conecta ahí el recálculo del paso 3.

---

## 4. Checklist de verificación en cada proyecto (5 minutos)
1. **Caso real del cliente (Transferencia → Efectivo en turno abierto):**
   - Entra a **Ventas**, abre una venta cobrada como *Transferencia*, pulsa **Cambiar Método de Pago**, elige *Efectivo* y escribe un motivo.
   - Verifica en **Ventas → Arqueos**: debe bajar *Transf./Créd.* y subir *Efectivo esperado en gaveta* por ese mismo valor.
2. **Caso en turno ya cerrado:**
   - Cambia el método de pago de una venta cuyo turno ya esté `closed`.
   - Verifica que en **Arqueos** el campo `Diferencia` se actualice automáticamente.
3. **Caso Pago Mixto y Auditoría (en Ventas Y en Arqueos):**
   - Cambia una venta de `$48.000` a *Mixto ($24.000 Efectivo + $24.000 Transferencia)* y confirma:
     - En el panel lateral: muestra **Desglose Pago Mixto** y la nota `[Cambio pago ...]` en **Notas**.
     - En la barra superior de **Ventas** (y en **Exportar Excel**): suma exactamente `+$24.000` a **Efectivo** y `+$24.000` a **Transferencias**, coincidiendo al peso con **Arqueos**.
4. **Caso `transferYA` (si aplica):**
   - Si la venta tenía cruce en `transferYA`, al cambiar de *Transferencia* a *Efectivo* ya no debe aparecer pendiente ni conciliada en **Conciliar Transferencias**.
