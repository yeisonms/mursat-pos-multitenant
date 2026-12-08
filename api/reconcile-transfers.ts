import { createClient } from "@supabase/supabase-js";

// Ventana de cruce automático: desde 15 minutos antes de registrar el pedido hasta 2 horas después
const MATCH_BEFORE_MS = 15 * 60 * 1000;
const MATCH_AFTER_MS = 120 * 60 * 1000;

/**
 * Resuelve el Merchant ID de transferYA estrictamente desde el registro del tenant activo.
 * Nunca cae en un UUID global quemado para evitar cruzar notificaciones bancarias entre negocios.
 */
export function resolveTenantMerchantId(
  tenantMerchantId: string | null | undefined
): string | null {
  const clean = String(tenantMerchantId ?? "").trim();
  return clean.length > 0 ? clean : null;
}

interface TransferYaDevice {
  id: string;
  label: string | null;
  status: string | null;
}

interface RawCapturedNotification {
  id: string;
  device_id: string;
  wallet_package: string | null;
  raw_title: string | null;
  raw_text: string | null;
  captured_at: number | string | null;
  received_at: number | string | null;
  processed_at: number | string | null;
  is_stale: boolean;
  status: string;
  amount: number | string | null;
  sender_name: string | null;
  payment_reference: string | null;
  created_at: string;
}

export interface NormalizedNotification {
  id: string;
  device_id: string;
  device_label: string;
  wallet_package: string | null;
  wallet_label: string;
  raw_title: string | null;
  raw_text: string | null;
  sender_name: string | null;
  payment_reference: string | null;
  amount: number;
  event_ms: number;
  event_iso: string;
  colombia_time: string;
}

function getColombiaTodayDateString(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatColombiaTime(ms: number): string {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(ms));
}

function formatWalletLabel(walletPackage: string | null, rawTitle: string | null): string {
  const pkg = (walletPackage || "").toLowerCase();
  const title = (rawTitle || "").toLowerCase();
  if (pkg.includes("nequi") || title.includes("nequi")) return "Nequi";
  if (pkg.includes("daviplata") || title.includes("daviplata")) return "Daviplata";
  if (pkg.includes("bancolombia") || title.includes("bancolombia")) return "Bancolombia";
  if (pkg.includes("davivienda") || title.includes("davivienda")) return "Davivienda";
  if (pkg.includes("bbva") || title.includes("bbva")) return "BBVA";
  if (pkg.includes("dale") || title.includes("dale")) return "Dale!";
  if (pkg.includes("movii") || title.includes("movii")) return "MOVii";
  if (pkg.includes("nubank") || pkg.includes("nu.") || title.includes("nu ")) return "Nu";
  if (pkg.includes("lulo") || title.includes("lulo")) return "Lulo Bank";
  if (title.includes("bre-b") || title.includes("breb")) return "Bre-B";
  if (walletPackage) {
    const parts = walletPackage.split(".");
    return parts[parts.length - 1] || walletPackage;
  }
  return "Transferencia";
}

function isTransferMethod(method: string | null | undefined): boolean {
  if (!method) return false;
  const norm = method
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (!norm) return false;
  if (norm.includes("efectivo") || norm === "cash") return false;
  if (
    norm.includes("credito") ||
    norm.includes("fiado") ||
    norm.includes("por cobrar") ||
    norm.includes("cartera")
  ) {
    return false;
  }
  if (norm.includes("datafono")) return false;
  return true;
}

export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido" });
  }

  // 1. Validar variables de entorno de Supabase POS y sesión del usuario autenticado
  const posUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const posAnonKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!posUrl || !posAnonKey) {
    return res.status(500).json({
      error: "Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en el entorno del servidor.",
      code: "MISSING_POS_CONFIG",
    });
  }

  const authHeader = String(req.headers?.authorization || "");
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!token) {
    return res.status(401).json({ error: "No autenticado. Token requerido." });
  }

  const posClient = createClient(posUrl, posAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });

  const {
    data: { user },
    error: authError,
  } = await posClient.auth.getUser(token);

  if (authError || !user) {
    return res.status(401).json({ error: "Sesión inválida o expirada." });
  }

  const { data: callerProfile } = await posClient
    .from("profiles")
    .select("id, role, full_name, tenant_id, is_superadmin")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !callerProfile ||
    (!callerProfile.is_superadmin &&
      !["admin", "subadmin", "cajero"].includes(callerProfile.role || ""))
  ) {
    return res.status(403).json({
      error: "No tienes permisos para acceder a la conciliación de transferencias.",
    });
  }

  const activeTenantId = callerProfile.tenant_id as string | null;
  if (!activeTenantId) {
    return res.status(400).json({
      error: "Debes ingresar a un negocio específico para conciliar sus transferencias.",
      code: "MISSING_ACTIVE_TENANT",
    });
  }

  // Consultar el Merchant ID propio del negocio activo en public.tenants
  const { data: activeTenant, error: tenantErr } = await posClient
    .from("tenants")
    .select("id, name, slug, transferya_merchant_id")
    .eq("id", activeTenantId)
    .maybeSingle();

  if (tenantErr) {
    if (
      tenantErr.code === "42703" ||
      String(tenantErr.message || "").includes("transferya_merchant_id")
    ) {
      return res.status(503).json({
        error:
          "Falta ejecutar el script 05_transferya_per_tenant.sql en el SQL Editor de Supabase para habilitar Merchant ID independiente por negocio.",
        code: "MISSING_TENANT_MERCHANT_COLUMN",
      });
    }
    return res.status(500).json({ error: tenantErr.message });
  }

  if (!activeTenant) {
    return res.status(404).json({ error: "Negocio activo no encontrado." });
  }

  const merchantId = resolveTenantMerchantId(activeTenant.transferya_merchant_id);
  if (!merchantId) {
    return res.status(422).json({
      error: `El negocio "${activeTenant.name}" aún no tiene configurado su Merchant ID de transferYA. Asígnalo en Configuración General o desde /superadmin → Módulos y Tema.`,
      code: "MISSING_TENANT_MERCHANT_ID",
    });
  }

  // 2. Validar credenciales privadas de la plataforma transferYA (SOLO servidor)
  const transferYaUrl = process.env.TRANSFERYA_SUPABASE_URL;
  const transferYaServiceKey = process.env.TRANSFERYA_SUPABASE_SERVICE_ROLE_KEY;

  if (!transferYaUrl || !transferYaServiceKey) {
    return res.status(503).json({
      error:
        "Faltan las variables privadas TRANSFERYA_SUPABASE_URL o TRANSFERYA_SUPABASE_SERVICE_ROLE_KEY en el servidor (Vercel / .env).",
      code: "MISSING_TRANSFERYA_CONFIG",
    });
  }

  const transferYaClient = createClient(transferYaUrl, transferYaServiceKey, {
    auth: { persistSession: false },
  });

  // ============================================================================
  // POST: Guardar conciliación manual, vincular notificación libre o revertir
  // ============================================================================
  if (req.method === "POST") {
    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      const action = body.action as string;

      if (action === "manual_approve") {
        const { orderId, shiftDate, cashRegisterId, notes } = body;
        if (!orderId || !shiftDate) {
          return res.status(400).json({ error: "Faltan orderId o shiftDate." });
        }

        const { error } = await posClient.from("transfer_reconciliations").upsert(
          {
            tenant_id: activeTenantId,
            order_id: orderId,
            cash_register_id: cashRegisterId || null,
            shift_date: shiftDate,
            status: "manual_approved",
            transferya_notification_id: null,
            transferya_snapshot: null,
            notes: notes?.trim() || "Verificado manualmente en cierre de turno",
            verified_by: user.id,
            verified_at: new Date().toISOString(),
          },
          { onConflict: "order_id" }
        );
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      if (action === "manual_match") {
        const { orderId, notificationId, shiftDate, cashRegisterId, notes } = body;
        if (!orderId || !notificationId || !shiftDate) {
          return res
            .status(400)
            .json({ error: "Faltan orderId, notificationId o shiftDate." });
        }

        // Verificar en transferYA que la notificación exista, pertenezca al comercio, sea PROCESSED e is_stale = false
        const { data: devices } = await transferYaClient
          .from("devices")
          .select("id, label")
          .eq("merchant_id", merchantId);
        const deviceMap = new Map<string, string>(
          (devices ?? []).map((d: any) => [d.id, d.label || d.id])
        );

        const { data: notif, error: notifErr } = await transferYaClient
          .from("captured_notifications")
          .select(
            "id, device_id, wallet_package, raw_title, raw_text, captured_at, is_stale, status, amount, sender_name, payment_reference, created_at"
          )
          .eq("id", notificationId)
          .maybeSingle();

        if (notifErr || !notif) {
          return res.status(404).json({ error: "Notificación no encontrada en transferYA." });
        }
        if (!deviceMap.has(notif.device_id)) {
          return res
            .status(403)
            .json({ error: "La notificación no pertenece a este comercio." });
        }
        if (notif.status !== "PROCESSED" || notif.is_stale) {
          return res.status(400).json({
            error: "Solo se pueden vincular notificaciones PROCESSED con is_stale = false.",
          });
        }

        const eventMs = notif.captured_at
          ? Number(notif.captured_at)
          : Date.parse(notif.created_at);

        const snapshot: NormalizedNotification = {
          id: notif.id,
          device_id: notif.device_id,
          device_label: deviceMap.get(notif.device_id) || notif.device_id,
          wallet_package: notif.wallet_package,
          wallet_label: formatWalletLabel(notif.wallet_package, notif.raw_title),
          raw_title: notif.raw_title,
          raw_text: notif.raw_text,
          sender_name: notif.sender_name,
          payment_reference: notif.payment_reference,
          amount: Math.round(Number(notif.amount || 0)),
          event_ms: eventMs,
          event_iso: new Date(eventMs).toISOString(),
          colombia_time: formatColombiaTime(eventMs),
        };

        const { error } = await posClient.from("transfer_reconciliations").upsert(
          {
            tenant_id: activeTenantId,
            order_id: orderId,
            cash_register_id: cashRegisterId || null,
            shift_date: shiftDate,
            status: "manual_matched",
            transferya_notification_id: notificationId,
            transferya_snapshot: snapshot,
            notes: notes?.trim() || "Emparejado manualmente en cierre",
            verified_by: user.id,
            verified_at: new Date().toISOString(),
          },
          { onConflict: "order_id" }
        );

        if (error) {
          if (error.code === "23505") {
            return res.status(409).json({
              error: "Esa notificación de transferYA ya está vinculada a otro pedido.",
            });
          }
          throw error;
        }
        return res.status(200).json({ ok: true });
      }

      if (action === "reset_order") {
        const { orderId } = body;
        if (!orderId) {
          return res.status(400).json({ error: "Falta orderId." });
        }
        const { error } = await posClient
          .from("transfer_reconciliations")
          .delete()
          .eq("tenant_id", activeTenantId)
          .eq("order_id", orderId);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      if (action === "confirm_auto_matches") {
        const { shiftDate, cashRegisterId, matches } = body as {
          shiftDate: string;
          cashRegisterId?: string | null;
          matches: {
            orderId: string;
            notification: NormalizedNotification;
          }[];
        };

        if (!shiftDate || !Array.isArray(matches)) {
          return res.status(400).json({ error: "Datos inválidos para guardar cruces." });
        }

        if (matches.length > 0) {
          const rows = matches.map((m) => ({
            tenant_id: activeTenantId,
            order_id: m.orderId,
            cash_register_id: cashRegisterId || null,
            shift_date: shiftDate,
            status: "auto_matched",
            transferya_notification_id: m.notification.id,
            transferya_snapshot: m.notification,
            notes: "Conciliación automática 1 a 1 confirmada en cierre",
            verified_by: user.id,
            verified_at: new Date().toISOString(),
          }));

          const { error } = await posClient
            .from("transfer_reconciliations")
            .upsert(rows, { onConflict: "order_id" });
          if (error) throw error;
        }

        return res.status(200).json({ ok: true, saved: matches.length });
      }

      return res.status(400).json({ error: `Acción desconocida: ${action}` });
    } catch (err: any) {
      const msg = String(err?.message || "Error al guardar conciliación");
      if (msg.includes("transfer_reconciliations") || err?.code === "PGRST205" || err?.code === "42P01") {
        return res.status(500).json({
          error:
            "Falta ejecutar el script de inicialización de transfer_reconciliations en el SQL Editor de Supabase.",
          code: "MISSING_RECONCILIATION_TABLE",
        });
      }
      return res.status(500).json({ error: msg });
    }
  }

  // ============================================================================
  // GET: Consultar turno (00:00:00 a 23:30:00 America/Bogota) y cruzar 1 a 1
  // ============================================================================
  try {
    const rawDate = String(req.query?.date || "").trim();
    const shiftDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : getColombiaTodayDateString();

    // Colombia (America/Bogota) es UTC-05:00 fijo todo el año:
    // Inicio: 00:00:00.000-05:00 | Cierre nocturno: 23:30:00.000-05:00
    const shiftStartIso = `${shiftDate}T00:00:00.000-05:00`;
    const shiftEndIso = `${shiftDate}T23:30:00.000-05:00`;
    const shiftStartMs = Date.parse(shiftStartIso);
    const shiftEndMs = Date.parse(shiftEndIso);

    // 3A. Consultar dispositivos de transferYA para este comercio
    const { data: devicesData, error: devicesError } = await transferYaClient
      .from("devices")
      .select("id, label, status")
      .eq("merchant_id", merchantId);

    if (devicesError) {
      throw new Error(`Error consultando devices en transferYA: ${devicesError.message}`);
    }

    const devices = (devicesData ?? []) as TransferYaDevice[];
    const deviceIds = devices.map((d) => d.id);
    const deviceLabelMap = new Map<string, string>(
      devices.map((d) => [d.id, d.label || d.id])
    );

    // 3B. Consultar captured_notifications en transferYA (SOLO PROCESSED e is_stale = false)
    let validNotifications: NormalizedNotification[] = [];

    if (deviceIds.length > 0) {
      // Margen de +-10 min sobre created_at para cubrir latencia de red, filtrando luego de forma exacta por eventMs en [00:00:00, 23:30:00] COT
      const queryFromIso = new Date(shiftStartMs - 10 * 60 * 1000).toISOString();
      const queryToIso = new Date(shiftEndMs + 10 * 60 * 1000).toISOString();

      const { data: rawNotifs, error: notifsError } = await transferYaClient
        .from("captured_notifications")
        .select(
          "id, device_id, wallet_package, raw_title, raw_text, captured_at, received_at, processed_at, is_stale, status, amount, sender_name, payment_reference, created_at"
        )
        .in("device_id", deviceIds)
        .eq("status", "PROCESSED")
        .eq("is_stale", false)
        .not("amount", "is", null)
        .gte("created_at", queryFromIso)
        .lte("created_at", queryToIso)
        .order("created_at", { ascending: true });

      if (notifsError) {
        throw new Error(
          `Error consultando captured_notifications en transferYA: ${notifsError.message}`
        );
      }

      validNotifications = ((rawNotifs ?? []) as RawCapturedNotification[])
        .filter((n) => n.status === "PROCESSED" && n.is_stale === false && n.amount !== null)
        .map((n) => {
          const eventMs = n.captured_at
            ? Number(n.captured_at)
            : Date.parse(n.created_at);
          return {
            id: n.id,
            device_id: n.device_id,
            device_label: deviceLabelMap.get(n.device_id) || n.device_id,
            wallet_package: n.wallet_package,
            wallet_label: formatWalletLabel(n.wallet_package, n.raw_title),
            raw_title: n.raw_title,
            raw_text: n.raw_text,
            sender_name: n.sender_name,
            payment_reference: n.payment_reference,
            amount: Math.round(Number(n.amount)),
            event_ms: eventMs,
            event_iso: new Date(eventMs).toISOString(),
            colombia_time: formatColombiaTime(eventMs),
          };
        })
        .filter((n) => n.event_ms >= shiftStartMs && n.event_ms <= shiftEndMs && n.amount > 0);
    }

    // 4. Consultar pedidos del turno estrictamente aislados al negocio activo (sin cancelados)
    const { data: tenantOrdersRaw, error: ordersError } = await posClient
      .from("orders")
      .select("*")
      .eq("tenant_id", activeTenantId)
      .gte("created_at", shiftStartIso)
      .lte("created_at", shiftEndIso)
      .not("status", "in", '("cancelado","rechazado","pendiente_online")')
      .order("created_at", { ascending: true });

    if (ordersError) {
      throw new Error(`Error consultando pedidos del negocio: ${ordersError.message}`);
    }

    // Filtrar pedidos cuyo cierre ocurrió dentro del mismo día (excluye pasados de medianoche)
    const shiftMidnightEndMs = Date.parse(`${shiftDate}T23:59:59.999-05:00`);
    const candidateOrders = (tenantOrdersRaw ?? []).filter((o: any) => {
      if (o.closed_at && Date.parse(o.closed_at) > shiftMidnightEndMs) return false;
      const pm = String(o.payment_method || "");
      return isTransferMethod(pm) || pm.toLowerCase().startsWith("mixto");
    });

    const candidateOrderIds = candidateOrders.map((o: any) => o.id);

    // Consultar payments de esos pedidos, perfiles del negocio y conciliaciones guardadas
    const [paymentsRes, profilesRes, reconciliationsRes] = await Promise.all([
      candidateOrderIds.length > 0
        ? posClient
            .from("payments")
            .select("id, order_id, amount, method, created_at")
            .eq("tenant_id", activeTenantId)
            .in("order_id", candidateOrderIds)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      posClient
        .from("profiles")
        .select("id, full_name, role")
        .eq("tenant_id", activeTenantId),
      candidateOrderIds.length > 0
        ? posClient
            .from("transfer_reconciliations")
            .select("*")
            .eq("tenant_id", activeTenantId)
            .in("order_id", candidateOrderIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    // Agrupar pagos por transferencia por orden (soporta tanto pago único como Pago Mixto)
    const transferPaymentByOrderId = new Map<string, { amount: number; created_at: string; methods: string[] }>();
    for (const p of paymentsRes.data ?? []) {
      if (!isTransferMethod(p.method)) continue;
      const existing = transferPaymentByOrderId.get(p.order_id);
      const amt = Math.round(Number(p.amount || 0));
      if (existing) {
        existing.amount += amt;
        if (p.method && !existing.methods.includes(p.method)) {
          existing.methods.push(p.method);
        }
      } else {
        transferPaymentByOrderId.set(p.order_id, {
          amount: amt,
          created_at: p.created_at,
          methods: p.method ? [p.method] : [],
        });
      }
    }

    // Incluir órdenes con pago por transferencia (único o parte de un Pago Mixto)
    const transferOrders = candidateOrders.filter((o: any) => {
      const pm = String(o.payment_method || "");
      if (pm.toLowerCase().startsWith("mixto")) {
        return transferPaymentByOrderId.has(o.id);
      }
      return isTransferMethod(pm);
    });

    const profileMap = new Map<string, { full_name: string; role: string }>();
    for (const pr of profilesRes.data ?? []) {
      profileMap.set(pr.id, {
        full_name: pr.full_name || "Sin nombre",
        role: pr.role || "",
      });
    }

    // Si la tabla transfer_reconciliations aún no se ha creado, continuamos limpiamente con mapa vacío
    const reconciliationTableMissing =
      !!reconciliationsRes.error &&
      (String(reconciliationsRes.error.message || "").includes("transfer_reconciliations") ||
        reconciliationsRes.error.code === "PGRST205" ||
        reconciliationsRes.error.code === "42P01");

    const savedRecByOrderId = new Map<string, any>();
    if (!reconciliationsRes.error && reconciliationsRes.data) {
      for (const r of reconciliationsRes.data) {
        savedRecByOrderId.set(r.order_id, r);
      }
    }

    // Preparar estructura normalizada de pedidos de transferencia del negocio activo
    const notifById = new Map<string, NormalizedNotification>(
      validNotifications.map((n) => [n.id, n])
    );

    const preparedOrders = transferOrders.map((o: any) => {
      const payment = transferPaymentByOrderId.get(o.id) || null;
      const rawOrderTotal = Math.round(Number(o.total_amount || 0));
      const rawTip = Math.round(Number(o.tip_amount || 0));
      const rawPaymentAmount = payment ? Math.round(Number(payment.amount || 0)) : null;

      // Regla de negocio: las propinas se pagan en efectivo aparte y NO hacen parte de la transferencia.
      const transferAmount =
        rawPaymentAmount !== null
          ? rawTip > 0 && rawPaymentAmount === rawOrderTotal + rawTip
            ? rawOrderTotal
            : rawPaymentAmount
          : rawOrderTotal;

      const createdMs = Date.parse(o.created_at);
      const paymentReferenceIso = payment?.created_at || o.closed_at || o.created_at;
      const paymentRefMs = Date.parse(paymentReferenceIso);

      const driverId =
        o.delivery_person_id ||
        (o.waiter_id && profileMap.get(o.waiter_id)?.role === "domiciliario"
          ? o.waiter_id
          : o.type === "domicilio"
          ? o.waiter_id
          : null);

      const staffId = driverId || o.waiter_id || null;

      return {
        id: o.id as string,
        order_number: o.order_number as number,
        type: o.type as "mesa" | "domicilio" | "recoger",
        status: o.status as string,
        client_name: (o.client_name as string | null) || null,
        payment_method: (o.payment_method as string | null) || "Transferencia",
        transfer_amount: transferAmount,
        tip_amount: rawTip,
        created_at: o.created_at as string,
        closed_at: (o.closed_at as string | null) || null,
        reference_time_iso: paymentReferenceIso as string,
        colombia_time: formatColombiaTime(paymentRefMs),
        created_ms: createdMs,
        payment_ref_ms: paymentRefMs,
        delivery_person_id: driverId as string | null,
        driver_name: driverId ? profileMap.get(driverId)?.full_name || null : null,
        staff_name: staffId ? profileMap.get(staffId)?.full_name || null : null,
      };
    });

    // ============================================================================
    // 5. ALGORITMO DE CRUCE 1 A 1
    // ============================================================================
    const usedOrderIds = new Set<string>();
    const usedNotificationIds = new Set<string>();

    type MatchResult = {
      reconciliation_status:
        | "auto_matched"
        | "manual_matched"
        | "manual_approved"
        | "pending_review";
      persisted: boolean;
      matched_notification: NormalizedNotification | null;
      time_diff_minutes: number | null;
      notes: string | null;
      verified_by_name: string | null;
      verified_at: string | null;
      review_reason: string | null;
    };

    const matchByOrderId = new Map<string, MatchResult>();

    // Paso 5A: Respetar conciliaciones ya guardadas en BD (manual_matched, manual_approved, o auto_matched congeladas)
    for (const ord of preparedOrders) {
      const saved = savedRecByOrderId.get(ord.id);
      if (!saved) continue;

      const verifierName = saved.verified_by
        ? profileMap.get(saved.verified_by)?.full_name || null
        : null;

      if (saved.status === "manual_approved") {
        usedOrderIds.add(ord.id);
        matchByOrderId.set(ord.id, {
          reconciliation_status: "manual_approved",
          persisted: true,
          matched_notification: null,
          time_diff_minutes: null,
          notes: saved.notes || "Aprobado manualmente",
          verified_by_name: verifierName,
          verified_at: saved.verified_at || null,
          review_reason: null,
        });
      } else if (
        (saved.status === "manual_matched" || saved.status === "auto_matched") &&
        saved.transferya_notification_id &&
        !usedNotificationIds.has(saved.transferya_notification_id)
      ) {
        const liveNotif =
          notifById.get(saved.transferya_notification_id) ||
          (saved.transferya_snapshot as NormalizedNotification | null) ||
          null;

        if (liveNotif) {
          usedOrderIds.add(ord.id);
          usedNotificationIds.add(saved.transferya_notification_id);
          const diffMs = Math.min(
            Math.abs(liveNotif.event_ms - ord.payment_ref_ms),
            Math.abs(liveNotif.event_ms - ord.created_ms)
          );
          matchByOrderId.set(ord.id, {
            reconciliation_status: saved.status,
            persisted: true,
            matched_notification: liveNotif,
            time_diff_minutes: Math.round(diffMs / 60000),
            notes: saved.notes || null,
            verified_by_name: verifierName,
            verified_at: saved.verified_at || null,
            review_reason: null,
          });
        }
      }
    }

    // Paso 5B: Generar todos los pares candidatos válidos (monto exacto COP + ventana [-15 min, +120 min])
    interface CandidatePair {
      orderId: string;
      notifId: string;
      distanceMs: number;
      orderCreatedMs: number;
      notifEventMs: number;
    }

    const candidates: CandidatePair[] = [];

    for (const ord of preparedOrders) {
      if (usedOrderIds.has(ord.id)) continue;

      const windowStart = Math.min(ord.created_ms, ord.payment_ref_ms) - MATCH_BEFORE_MS;
      const windowEnd = Math.max(ord.created_ms, ord.payment_ref_ms) + MATCH_AFTER_MS;

      for (const notif of validNotifications) {
        if (usedNotificationIds.has(notif.id)) continue;
        if (notif.amount !== ord.transfer_amount) continue;
        if (notif.event_ms < windowStart || notif.event_ms > windowEnd) continue;

        const distanceMs = Math.min(
          Math.abs(notif.event_ms - ord.payment_ref_ms),
          Math.abs(notif.event_ms - ord.created_ms)
        );

        candidates.push({
          orderId: ord.id,
          notifId: notif.id,
          distanceMs,
          orderCreatedMs: ord.created_ms,
          notifEventMs: notif.event_ms,
        });
      }
    }

    // Ordenar de menor a mayor distancia temporal para priorizar siempre el pago más cercano (regla 1 a 1)
    candidates.sort((a, b) => {
      if (a.distanceMs !== b.distanceMs) return a.distanceMs - b.distanceMs;
      if (a.orderCreatedMs !== b.orderCreatedMs) return a.orderCreatedMs - b.orderCreatedMs;
      return a.notifEventMs - b.notifEventMs;
    });

    for (const c of candidates) {
      if (usedOrderIds.has(c.orderId) || usedNotificationIds.has(c.notifId)) continue;
      const notif = notifById.get(c.notifId)!;
      usedOrderIds.add(c.orderId);
      usedNotificationIds.add(c.notifId);

      matchByOrderId.set(c.orderId, {
        reconciliation_status: "auto_matched",
        persisted: false,
        matched_notification: notif,
        time_diff_minutes: Math.round(c.distanceMs / 60000),
        notes: null,
        verified_by_name: null,
        verified_at: null,
        review_reason: null,
      });
    }

    // Paso 5C: Completar motivo diagnóstico para los pedidos que quedaron sin emparejar (Revisar manual)
    const unmatchedNotifications = validNotifications
      .filter((n) => !usedNotificationIds.has(n.id))
      .sort((a, b) => b.event_ms - a.event_ms);

    const finalOrders = preparedOrders
      .map((ord) => {
        const existing = matchByOrderId.get(ord.id);
        if (existing) {
          return { ...ord, ...existing };
        }

        const sameAmountUnmatched = unmatchedNotifications.some(
          (n) => n.amount === ord.transfer_amount
        );
        const sameAmountTotal = validNotifications.filter(
          (n) => n.amount === ord.transfer_amount
        ).length;

        let reviewReason = `No se encontró transferencia PROCESSED por $${ord.transfer_amount.toLocaleString("es-CO")}`;
        if (sameAmountUnmatched) {
          reviewReason =
            "Hay un pago libre del mismo monto fuera de la ventana horaria (-15m a +2h)";
        } else if (sameAmountTotal > 0) {
          reviewReason =
            "Otro pedido del mismo monto se emparejó con la transferencia más cercana";
        }

        return {
          ...ord,
          reconciliation_status: "pending_review" as const,
          persisted: false,
          matched_notification: null,
          time_diff_minutes: null,
          notes: null,
          verified_by_name: null,
          verified_at: null,
          review_reason: reviewReason,
        };
      })
      .sort((a, b) => b.created_ms - a.created_ms);

    // 6. Calcular resumen superior
    const verifiedOrders = finalOrders.filter(
      (o) => o.reconciliation_status !== "pending_review"
    );
    const pendingOrders = finalOrders.filter(
      (o) => o.reconciliation_status === "pending_review"
    );

    const summary = {
      totalOrders: finalOrders.length,
      totalAmount: finalOrders.reduce((s, o) => s + o.transfer_amount, 0),
      verifiedCount: verifiedOrders.length,
      verifiedAmount: verifiedOrders.reduce((s, o) => s + o.transfer_amount, 0),
      pendingCount: pendingOrders.length,
      pendingAmount: pendingOrders.reduce((s, o) => s + o.transfer_amount, 0),
      unmatchedNotificationsCount: unmatchedNotifications.length,
      unmatchedNotificationsAmount: unmatchedNotifications.reduce(
        (s, n) => s + n.amount,
        0
      ),
    };

    return res.status(200).json({
      shift: {
        date: shiftDate,
        startIso: shiftStartIso,
        endIso: shiftEndIso,
        cutoffLabel: "23:30 COT",
        tenantName: activeTenant.name,
        merchantId,
        devicesCount: devices.length,
        totalProcessedNotifications: validNotifications.length,
      },
      reconciliationTableMissing,
      summary,
      orders: finalOrders,
      unmatchedNotifications,
    });
  } catch (err: any) {
    console.error("Error en /api/reconcile-transfers:", err);
    return res.status(500).json({
      error: err?.message || "Error interno consultando conciliación de transferencias",
    });
  }
}
