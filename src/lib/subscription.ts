import { BRAND } from "@/config/brand";
import { SAAS_PLANS, type PlanCode, type SubscriptionStatus } from "@/lib/themes";
import type { Tenant } from "@/types/database";

export const DEFAULT_SUBSCRIPTION_TIMEZONE = "America/Bogota";
export const TRIAL_GRACE_DAYS = 0;
export const PAID_GRACE_DAYS = 3;
export const TRIAL_REMINDER_DAYS = 3;
export const PAID_REMINDER_DAYS = 5;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export type SubscriptionPhase = "ok" | "reminder" | "urgent" | "grace" | "blocked";

export type SubscriptionBlockReason =
  | "manual_suspended"
  | "trial_expired"
  | "subscription_expired"
  | null;

export interface SubscriptionEvaluation {
  rawStatus: SubscriptionStatus;
  phase: SubscriptionPhase;
  isBlocked: boolean;
  blockReason: SubscriptionBlockReason;
  isExpired: boolean;
  isTrial: boolean;
  todayIso: string;
  endsAt: string | null;
  cutoffDate: string | null;
  daysRemaining: number | null;
  daysOverdue: number;
  daysUntilBlock: number | null;
  showBannerToRole: boolean;
  showModalToRole: boolean;
  bannerTone: "info" | "warning" | "danger" | null;
  title: string | null;
  message: string | null;
  shortBadge: string | null;
  superadminNeedsAttention: boolean;
}

function normalizeIsoDate(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim().slice(0, 10);
  return ISO_DATE_RE.test(trimmed) ? trimmed : null;
}

function parseIsoParts(iso: string): [number, number, number] {
  const match = ISO_DATE_RE.exec(iso);
  if (!match) {
    throw new Error(`Invalid ISO date: ${iso}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function getTodayIsoInTimezone(
  timezone: string = DEFAULT_SUBSCRIPTION_TIMEZONE,
  now: Date = new Date()
): string {
  const safeFormat = (tz: string) => {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = formatter.formatToParts(now);
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
    return formatter.format(now);
  };

  try {
    return safeFormat(timezone || DEFAULT_SUBSCRIPTION_TIMEZONE);
  } catch {
    try {
      return safeFormat(DEFAULT_SUBSCRIPTION_TIMEZONE);
    } catch {
      return now.toISOString().slice(0, 10);
    }
  }
}

export function diffCalendarDays(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = parseIsoParts(fromIso);
  const [y2, m2, d2] = parseIsoParts(toIso);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / MS_PER_DAY);
}

export function addDaysToIso(baseIso: string, days: number): string {
  const [y, m, d] = parseIsoParts(baseIso);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function formatIsoDateEsCo(isoDate: string | null | undefined): string {
  const normalized = normalizeIsoDate(isoDate);
  if (!normalized) return "Sin fecha";
  const [year, month, day] = normalized.split("-");
  return `${day}/${month}/${year}`;
}

export function normalizeWhatsappPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 10 && digits.startsWith("3")) {
    return `57${digits}`;
  }
  return digits.length >= 10 ? digits : null;
}

function getPlanLabelAndPrice(tenant?: Partial<Tenant> | null): {
  planName: string;
  monthlyPrice: number;
} {
  const planKey = (
    tenant?.plan_code && tenant.plan_code in SAAS_PLANS ? tenant.plan_code : "pro"
  ) as PlanCode;
  const planDef = SAAS_PLANS[planKey];
  const monthlyPrice =
    typeof tenant?.monthly_price === "number" && !Number.isNaN(tenant.monthly_price)
      ? tenant.monthly_price
      : planDef.suggestedMonthlyCop;
  return {
    planName: planDef.name,
    monthlyPrice,
  };
}

function formatCop(amount: number): string {
  return `$${Math.round(amount).toLocaleString("es-CO")}`;
}

export function evaluateTenantSubscription(
  tenant: Partial<Tenant> | null | undefined,
  options?: {
    now?: Date;
    role?: string | null;
    isSuperadmin?: boolean;
  }
): SubscriptionEvaluation {
  const now = options?.now ?? new Date();
  const role = options?.role ?? null;
  const isSuperadmin = Boolean(options?.isSuperadmin);
  const isManager = role === "admin" || role === "subadmin";

  const timezone = tenant?.timezone || DEFAULT_SUBSCRIPTION_TIMEZONE;
  const todayIso = getTodayIsoInTimezone(timezone, now);
  const rawStatus: SubscriptionStatus = tenant?.subscription_status
    ? tenant.subscription_status
    : tenant?.is_active === false
    ? "suspended"
    : "active";
  const endsAt = normalizeIsoDate(tenant?.subscription_ends_at);
  const isTrial = rawStatus === "trial";

  if (!tenant) {
    return {
      rawStatus: "active",
      phase: "ok",
      isBlocked: false,
      blockReason: null,
      isExpired: false,
      isTrial: false,
      todayIso,
      endsAt: null,
      cutoffDate: null,
      daysRemaining: null,
      daysOverdue: 0,
      daysUntilBlock: null,
      showBannerToRole: false,
      showModalToRole: false,
      bannerTone: null,
      title: null,
      message: null,
      shortBadge: null,
      superadminNeedsAttention: false,
    };
  }

  // 1. Suspensión manual por Superadmin
  if (tenant.is_active === false || rawStatus === "suspended") {
    return {
      rawStatus: "suspended",
      phase: "blocked",
      isBlocked: true,
      blockReason: "manual_suspended",
      isExpired: endsAt ? diffCalendarDays(todayIso, endsAt) < 0 : false,
      isTrial: false,
      todayIso,
      endsAt,
      cutoffDate: endsAt,
      daysRemaining: endsAt ? diffCalendarDays(todayIso, endsAt) : null,
      daysOverdue: endsAt ? Math.max(0, -diffCalendarDays(todayIso, endsAt)) : 0,
      daysUntilBlock: 0,
      showBannerToRole: false,
      showModalToRole: false,
      bannerTone: "danger",
      title: "Negocio temporalmente inactivo",
      message:
        "El acceso operativo se encuentra pausado. Contacta a soporte para reactivarlo.",
      shortBadge: "Suspendido",
      superadminNeedsAttention: true,
    };
  }

  // 2. Comercio en Período de Prueba (0 días de gracia: se bloquea al día siguiente)
  if (rawStatus === "trial") {
    if (!endsAt) {
      return {
        rawStatus,
        phase: "ok",
        isBlocked: false,
        blockReason: null,
        isExpired: false,
        isTrial: true,
        todayIso,
        endsAt: null,
        cutoffDate: null,
        daysRemaining: null,
        daysOverdue: 0,
        daysUntilBlock: null,
        showBannerToRole: false,
        showModalToRole: false,
        bannerTone: null,
        title: null,
        message: null,
        shortBadge: null,
        superadminNeedsAttention: false,
      };
    }

    const daysRemaining = diffCalendarDays(todayIso, endsAt);
    const cutoffDate = addDaysToIso(endsAt, TRIAL_GRACE_DAYS + 1);
    const formattedEnd = formatIsoDateEsCo(endsAt);

    if (daysRemaining < -TRIAL_GRACE_DAYS) {
      const daysOverdue = Math.abs(daysRemaining);
      return {
        rawStatus,
        phase: "blocked",
        isBlocked: true,
        blockReason: "trial_expired",
        isExpired: true,
        isTrial: true,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue,
        daysUntilBlock: 0,
        showBannerToRole: false,
        showModalToRole: false,
        bannerTone: "danger",
        title: "Tu período de prueba finalizó",
        message: `Tu prueba gratuita finalizó el ${formattedEnd}. Activa tu plan para continuar operando.`,
        shortBadge: `Prueba vencida (hace ${daysOverdue}d)`,
        superadminNeedsAttention: true,
      };
    }

    if (daysRemaining === 0) {
      return {
        rawStatus,
        phase: "urgent",
        isBlocked: false,
        blockReason: null,
        isExpired: false,
        isTrial: true,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue: 0,
        daysUntilBlock: 1,
        showBannerToRole: !isSuperadmin,
        showModalToRole: !isSuperadmin,
        bannerTone: "danger",
        title: "Tu prueba gratis vence hoy",
        message: `Hoy (${formattedEnd}) es el último día de tu prueba gratuita. Mañana el acceso se bloqueará automáticamente si no activas tu plan.`,
        shortBadge: "Prueba vence hoy",
        superadminNeedsAttention: true,
      };
    }

    if (daysRemaining === 1) {
      return {
        rawStatus,
        phase: "urgent",
        isBlocked: false,
        blockReason: null,
        isExpired: false,
        isTrial: true,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue: 0,
        daysUntilBlock: 2,
        showBannerToRole: !isSuperadmin,
        showModalToRole: !isSuperadmin,
        bannerTone: "warning",
        title: "Tu prueba gratis vence mañana",
        message: `Tu prueba gratuita finaliza mañana (${formattedEnd}). Activa tu plan antes del cierre para evitar el bloqueo automático.`,
        shortBadge: "Prueba vence mañana",
        superadminNeedsAttention: true,
      };
    }

    if (daysRemaining <= TRIAL_REMINDER_DAYS) {
      return {
        rawStatus,
        phase: "reminder",
        isBlocked: false,
        blockReason: null,
        isExpired: false,
        isTrial: true,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue: 0,
        daysUntilBlock: daysRemaining + 1,
        showBannerToRole: !isSuperadmin && isManager,
        showModalToRole: false,
        bannerTone: "info",
        title: `Te quedan ${daysRemaining} días de prueba gratis`,
        message: `Tu período de prueba termina el ${formattedEnd}. Escríbenos por WhatsApp para activar tu plan sin interrupciones.`,
        shortBadge: `Prueba: ${daysRemaining}d`,
        superadminNeedsAttention: true,
      };
    }

    return {
      rawStatus,
      phase: "ok",
      isBlocked: false,
      blockReason: null,
      isExpired: false,
      isTrial: true,
      todayIso,
      endsAt,
      cutoffDate,
      daysRemaining,
      daysOverdue: 0,
      daysUntilBlock: daysRemaining + 1,
      showBannerToRole: false,
      showModalToRole: false,
      bannerTone: null,
      title: null,
      message: null,
      shortBadge: daysRemaining <= 5 ? `Prueba: ${daysRemaining}d` : null,
      superadminNeedsAttention: daysRemaining <= 5,
    };
  }

  // 3. Comercio Pago (active / past_due) — 3 días de gracia; se bloquea el día +4
  if (endsAt) {
    const daysRemaining = diffCalendarDays(todayIso, endsAt);
    const cutoffDate = addDaysToIso(endsAt, PAID_GRACE_DAYS + 1);
    const formattedEnd = formatIsoDateEsCo(endsAt);
    const formattedCutoff = formatIsoDateEsCo(cutoffDate);

    if (daysRemaining < -PAID_GRACE_DAYS) {
      const daysOverdue = Math.abs(daysRemaining);
      return {
        rawStatus,
        phase: "blocked",
        isBlocked: true,
        blockReason: "subscription_expired",
        isExpired: true,
        isTrial: false,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue,
        daysUntilBlock: 0,
        showBannerToRole: false,
        showModalToRole: false,
        bannerTone: "danger",
        title: "Suscripción vencida — Acceso pausado",
        message: `Tu suscripción venció el ${formattedEnd} y el período de gracia de ${PAID_GRACE_DAYS} días finalizó. Envía tu comprobante para reactivar el acceso.`,
        shortBadge: `Vencido hace ${daysOverdue}d (Bloqueado)`,
        superadminNeedsAttention: true,
      };
    }

    if (daysRemaining < 0) {
      const daysOverdue = Math.abs(daysRemaining);
      const daysUntilBlock = PAID_GRACE_DAYS + 1 - daysOverdue;
      return {
        rawStatus,
        phase: "grace",
        isBlocked: false,
        blockReason: null,
        isExpired: true,
        isTrial: false,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue,
        daysUntilBlock,
        showBannerToRole: !isSuperadmin,
        showModalToRole: !isSuperadmin,
        bannerTone: "danger",
        title: `Pago vencido hace ${daysOverdue} ${daysOverdue === 1 ? "día" : "días"} — Período de gracia`,
        message: `Tu suscripción venció el ${formattedEnd}. El acceso se suspenderá automáticamente el ${formattedCutoff} si no registramos tu pago.`,
        shortBadge: `En gracia (corte ${formattedCutoff})`,
        superadminNeedsAttention: true,
      };
    }

    if (rawStatus === "past_due") {
      return {
        rawStatus,
        phase: "grace",
        isBlocked: false,
        blockReason: null,
        isExpired: false,
        isTrial: false,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue: 0,
        daysUntilBlock: daysRemaining + PAID_GRACE_DAYS + 1,
        showBannerToRole: !isSuperadmin,
        showModalToRole: !isSuperadmin,
        bannerTone: "danger",
        title: "Pago pendiente de confirmación",
        message: `Tu cuenta presenta un pago pendiente (corte ${formattedEnd}). Envía tu comprobante por WhatsApp para evitar la suspensión automática.`,
        shortBadge: "Pago pendiente",
        superadminNeedsAttention: true,
      };
    }

    if (daysRemaining === 0) {
      return {
        rawStatus,
        phase: "urgent",
        isBlocked: false,
        blockReason: null,
        isExpired: false,
        isTrial: false,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue: 0,
        daysUntilBlock: PAID_GRACE_DAYS + 1,
        showBannerToRole: !isSuperadmin,
        showModalToRole: !isSuperadmin,
        bannerTone: "danger",
        title: "Tu suscripción vence hoy",
        message: `Hoy (${formattedEnd}) vence tu mensualidad. Realiza tu pago para evitar interrupciones; el corte automático es el ${formattedCutoff}.`,
        shortBadge: "Vence hoy",
        superadminNeedsAttention: true,
      };
    }

    if (daysRemaining === 1) {
      return {
        rawStatus,
        phase: "urgent",
        isBlocked: false,
        blockReason: null,
        isExpired: false,
        isTrial: false,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue: 0,
        daysUntilBlock: PAID_GRACE_DAYS + 2,
        showBannerToRole: !isSuperadmin,
        showModalToRole: !isSuperadmin,
        bannerTone: "warning",
        title: "Tu suscripción vence mañana",
        message: `Tu mensualidad vence mañana (${formattedEnd}). Envía tu comprobante por WhatsApp para mantener tu cuenta al día.`,
        shortBadge: "Vence mañana",
        superadminNeedsAttention: true,
      };
    }

    if (daysRemaining <= PAID_REMINDER_DAYS) {
      return {
        rawStatus,
        phase: "reminder",
        isBlocked: false,
        blockReason: null,
        isExpired: false,
        isTrial: false,
        todayIso,
        endsAt,
        cutoffDate,
        daysRemaining,
        daysOverdue: 0,
        daysUntilBlock: daysRemaining + PAID_GRACE_DAYS + 1,
        showBannerToRole: !isSuperadmin && isManager,
        showModalToRole: false,
        bannerTone: "info",
        title: `Tu suscripción vence en ${daysRemaining} días`,
        message: `Fecha de vencimiento: ${formattedEnd}. Renueva a tiempo para seguir operando sin interrupciones.`,
        shortBadge: `Vence en ${daysRemaining}d`,
        superadminNeedsAttention: true,
      };
    }

    return {
      rawStatus,
      phase: "ok",
      isBlocked: false,
      blockReason: null,
      isExpired: false,
      isTrial: false,
      todayIso,
      endsAt,
      cutoffDate,
      daysRemaining,
      daysOverdue: 0,
      daysUntilBlock: daysRemaining + PAID_GRACE_DAYS + 1,
      showBannerToRole: false,
      showModalToRole: false,
      bannerTone: null,
      title: null,
      message: null,
      shortBadge: null,
      superadminNeedsAttention: false,
    };
  }

  // Sin fecha de vencimiento pero marcado manualmente como Pago Pendiente
  if (rawStatus === "past_due") {
    return {
      rawStatus,
      phase: "grace",
      isBlocked: false,
      blockReason: null,
      isExpired: false,
      isTrial: false,
      todayIso,
      endsAt: null,
      cutoffDate: null,
      daysRemaining: null,
      daysOverdue: 0,
      daysUntilBlock: null,
      showBannerToRole: !isSuperadmin,
      showModalToRole: !isSuperadmin,
      bannerTone: "danger",
      title: "Pago pendiente de confirmación",
      message:
        "Tu cuenta presenta un pago pendiente. Envía tu comprobante por WhatsApp para mantener activo tu servicio.",
      shortBadge: "Pago pendiente",
      superadminNeedsAttention: true,
    };
  }

  return {
    rawStatus,
    phase: "ok",
    isBlocked: false,
    blockReason: null,
    isExpired: false,
    isTrial: false,
    todayIso,
    endsAt: null,
    cutoffDate: null,
    daysRemaining: null,
    daysOverdue: 0,
    daysUntilBlock: null,
    showBannerToRole: false,
    showModalToRole: false,
    bannerTone: null,
    title: null,
    message: null,
    shortBadge: null,
    superadminNeedsAttention: false,
  };
}

export function buildSupportBillingWhatsappUrl(
  tenant: Partial<Tenant>,
  evaluation: SubscriptionEvaluation
): string {
  const supportPhone = normalizeWhatsappPhone(BRAND.supportWhatsapp) || "573144886484";
  const tenantName = tenant.name || "mi negocio";
  const { planName, monthlyPrice } = getPlanLabelAndPrice(tenant);
  const priceLine = monthlyPrice > 0 ? ` (${formatCop(monthlyPrice)}/mes)` : "";
  const dateLabel = evaluation.endsAt ? formatIsoDateEsCo(evaluation.endsAt) : null;

  let text = "";
  if (evaluation.blockReason === "trial_expired" || evaluation.isTrial) {
    text = [
      `Hola equipo de *${BRAND.productName}* 👋`,
      `Quiero activar el plan *${planName}*${priceLine} para el negocio *${tenantName}*`,
      dateLabel ? `(prueba con vencimiento el ${dateLabel}).` : ".",
      `¿Me indican los datos para realizar el pago?`,
    ]
      .filter(Boolean)
      .join(" ");
  } else if (evaluation.blockReason === "manual_suspended") {
    text = `Hola equipo de *${BRAND.productName}* 👋 Necesito ayuda para reactivar el acceso del negocio *${tenantName}* (${planName}${priceLine}).`;
  } else if (
    evaluation.blockReason === "subscription_expired" ||
    evaluation.phase === "grace"
  ) {
    text = [
      `Hola equipo de *${BRAND.productName}* 👋`,
      `Envío consulta/comprobante para renovar la suscripción de *${tenantName}* — *${planName}*${priceLine}`,
      dateLabel ? `(vencimiento: ${dateLabel}).` : ".",
    ]
      .filter(Boolean)
      .join(" ");
  } else {
    text = [
      `Hola equipo de *${BRAND.productName}* 👋`,
      `Quiero renovar o enviar comprobante de *${tenantName}* — *${planName}*${priceLine}`,
      dateLabel ? `(próximo corte: ${dateLabel}).` : ".",
    ]
      .filter(Boolean)
      .join(" ");
  }

  return `https://wa.me/${supportPhone}?text=${encodeURIComponent(text)}`;
}

export function buildSuperadminPaymentReminderMessage(
  tenant: Partial<Tenant>,
  evaluation: SubscriptionEvaluation
): string {
  const businessName = tenant.name || "tu negocio";
  const { planName, monthlyPrice } = getPlanLabelAndPrice(tenant);
  const priceText = monthlyPrice > 0 ? formatCop(monthlyPrice) : "el valor acordado";
  const formattedEnd = formatIsoDateEsCo(evaluation.endsAt);
  const formattedCutoff = evaluation.cutoffDate
    ? formatIsoDateEsCo(evaluation.cutoffDate)
    : null;

  if (evaluation.blockReason === "trial_expired") {
    return [
      `¡Hola! Te escribimos de *${BRAND.productName}* 👋`,
      ``,
      `El período de prueba gratuito de *${businessName}* finalizó el *${formattedEnd}* y el acceso quedó pausado automáticamente.`,
      `Para continuar usando el sistema con todos tus datos guardados, puedes activar tu *${planName}* por *${priceText}/mes*.`,
      ``,
      `¿Deseas que te enviemos los datos de pago para reactivarlo hoy mismo?`,
    ].join("\n");
  }

  if (evaluation.isTrial) {
    return [
      `¡Hola! Te escribimos de *${BRAND.productName}* 👋`,
      ``,
      `Te recordamos que la prueba gratuita de *${businessName}* finaliza el *${formattedEnd}*.`,
      `Para que tu equipo siga operando sin interrupciones, puedes activar tu *${planName}* por *${priceText}/mes*.`,
      ``,
      `Quedamos atentos para ayudarte con la activación.`,
    ].join("\n");
  }

  if (evaluation.blockReason === "subscription_expired") {
    return [
      `¡Hola! Te escribimos de *${BRAND.productName}* 👋`,
      ``,
      `La suscripción de *${businessName}* (*${planName}* — *${priceText}/mes*) venció el *${formattedEnd}* y tras cumplir los ${PAID_GRACE_DAYS} días de gracia el acceso se pausó automáticamente.`,
      `Tus datos siguen 100% seguros. Envíanos tu comprobante de pago por aquí y reactivamos tu sistema de inmediato.`,
    ].join("\n");
  }

  if (evaluation.phase === "grace") {
    return [
      `¡Hola! Te escribimos de *${BRAND.productName}* 👋`,
      ``,
      `Te recordamos que la mensualidad de *${businessName}* (*${planName}* — *${priceText}*) venció el *${formattedEnd}*.`,
      formattedCutoff
        ? `Actualmente estás en período de gracia: el sistema se pausará automáticamente el *${formattedCutoff}* si no registramos el pago.`
        : `Actualmente tu cuenta presenta pago pendiente.`,
      ``,
      `Si ya realizaste el pago, por favor compártenos el comprobante por este medio para confirmarlo.`,
    ].join("\n");
  }

  return [
    `¡Hola! Te escribimos de *${BRAND.productName}* 👋`,
    ``,
    `Te recordamos amablemente que la suscripción de *${businessName}* (*${planName}* — *${priceText}/mes*) tiene fecha de corte el *${formattedEnd}*.`,
    ``,
    `Quedamos atentos a tu comprobante para mantener tu cuenta al día sin interrupciones.`,
  ].join("\n");
}

export function buildSuperadminPaymentReminderUrl(
  tenant: Partial<Tenant>,
  evaluation: SubscriptionEvaluation
): string | null {
  const normalizedPhone = normalizeWhatsappPhone(tenant.contact_phone);
  if (!normalizedPhone) return null;
  const msg = buildSuperadminPaymentReminderMessage(tenant, evaluation);
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(msg)}`;
}
