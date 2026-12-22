import { useEffect, useState } from "react";
import { AlertTriangle, Clock, MessageCircle, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  buildSupportBillingWhatsappUrl,
  evaluateTenantSubscription,
  formatIsoDateEsCo,
} from "@/lib/subscription";
import { SAAS_PLANS, type PlanCode } from "@/lib/themes";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function safeGetSessionStorage(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetSessionStorage(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // ignore storage errors (private browsing / restricted environment)
  }
}

function safeGetLocalStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetLocalStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

export function SubscriptionNotice() {
  const { tenant, role, isSuperadmin } = useAuth();
  const evaluation = tenant
    ? evaluateTenantSubscription(tenant, { role, isSuperadmin })
    : null;

  const tenantId = tenant?.id ?? "";
  const todayIso = evaluation?.todayIso ?? "";
  const phase = evaluation?.phase ?? "ok";

  const bannerDismissKey = `muvendi_sub_banner_dismissed_${tenantId}_${todayIso}`;
  const modalAckKey = `muvendi_sub_modal_ack_${tenantId}_${phase}_${todayIso}`;

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!tenant || !evaluation || isSuperadmin || evaluation.isBlocked) {
      setBannerDismissed(false);
      setModalOpen(false);
      return;
    }

    if (evaluation.bannerTone === "info") {
      setBannerDismissed(safeGetSessionStorage(bannerDismissKey) === "1");
    } else {
      setBannerDismissed(false);
    }

    if (evaluation.showModalToRole) {
      setModalOpen(safeGetLocalStorage(modalAckKey) !== "1");
    } else {
      setModalOpen(false);
    }
  }, [
    tenant,
    tenantId,
    isSuperadmin,
    evaluation?.isBlocked,
    evaluation?.bannerTone,
    evaluation?.showModalToRole,
    bannerDismissKey,
    modalAckKey,
  ]);

  if (
    !tenant ||
    !evaluation ||
    isSuperadmin ||
    evaluation.isBlocked ||
    (!evaluation.showBannerToRole && !evaluation.showModalToRole)
  ) {
    return null;
  }

  const whatsappUrl = buildSupportBillingWhatsappUrl(tenant, evaluation);
  const planKey = (
    tenant.plan_code && tenant.plan_code in SAAS_PLANS ? tenant.plan_code : "pro"
  ) as PlanCode;
  const planName = SAAS_PLANS[planKey].name;
  const monthlyPrice =
    typeof tenant.monthly_price === "number" && !Number.isNaN(tenant.monthly_price)
      ? tenant.monthly_price
      : SAAS_PLANS[planKey].suggestedMonthlyCop;

  const isInfo = evaluation.bannerTone === "info";
  const isWarning = evaluation.bannerTone === "warning";

  const bannerStyles = isInfo
    ? "bg-sky-50 border-b border-sky-200 text-sky-950"
    : isWarning
    ? "bg-amber-50 border-b border-amber-300 text-amber-950"
    : "bg-red-50 border-b border-red-300 text-red-950";

  const iconStyles = isInfo
    ? "text-sky-600"
    : isWarning
    ? "text-amber-600"
    : "text-red-600";

  const ctaStyles = isInfo
    ? "bg-sky-600 hover:bg-sky-700 text-white"
    : isWarning
    ? "bg-amber-600 hover:bg-amber-700 text-white"
    : "bg-red-600 hover:bg-red-700 text-white";

  const BannerIcon = isInfo ? Clock : AlertTriangle;

  const handleDismissBanner = () => {
    safeSetSessionStorage(bannerDismissKey, "1");
    setBannerDismissed(true);
  };

  const handleAcknowledgeModal = () => {
    safeSetLocalStorage(modalAckKey, "1");
    setModalOpen(false);
  };

  const ctaLabel = evaluation.isTrial
    ? "Activar plan por WhatsApp"
    : "Enviar comprobante por WhatsApp";

  return (
    <>
      {evaluation.showBannerToRole && !bannerDismissed && (
        <div
          role="status"
          className={`${bannerStyles} px-4 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0 z-40`}
        >
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <BannerIcon className={`h-4 w-4 shrink-0 mt-0.5 sm:mt-0 ${iconStyles}`} />
            <div className="min-w-0 leading-snug">
              <strong className="font-bold mr-1.5">{evaluation.title}:</strong>
              <span>{evaluation.message}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold text-xs transition-colors whitespace-nowrap ${ctaStyles}`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {ctaLabel}
            </a>
            {isInfo && (
              <button
                type="button"
                aria-label="Cerrar recordatorio"
                onClick={handleDismissBanner}
                className="p-1 rounded-md hover:bg-sky-200/60 text-sky-700 transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {evaluation.showModalToRole && (
        <Dialog
          open={modalOpen}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              handleAcknowledgeModal();
            }
          }}
        >
          <DialogContent className="max-w-md rounded-2xl">
            <DialogHeader className="space-y-3">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                  isWarning
                    ? "bg-amber-100 text-amber-600"
                    : "bg-red-100 text-red-600"
                }`}
              >
                <AlertTriangle className="h-6 w-6" />
              </div>
              <DialogTitle className="text-xl font-bold text-slate-900">
                {evaluation.title}
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-600 leading-relaxed">
                {evaluation.message}
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Negocio</span>
                <strong className="text-slate-900">{tenant.name}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Plan</span>
                <strong className="text-slate-900">{planName}</strong>
              </div>
              {monthlyPrice > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Mensualidad acordada</span>
                  <strong className="text-slate-900">
                    ${Math.round(monthlyPrice).toLocaleString("es-CO")} COP
                  </strong>
                </div>
              )}
              {evaluation.endsAt && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Fecha de vencimiento</span>
                  <strong className="text-slate-900">
                    {formatIsoDateEsCo(evaluation.endsAt)}
                  </strong>
                </div>
              )}
              {evaluation.cutoffDate && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Fecha límite / corte automático</span>
                  <strong className="text-red-700">
                    {formatIsoDateEsCo(evaluation.cutoffDate)}
                  </strong>
                </div>
              )}
            </div>

            <DialogFooter className="flex-col sm:flex-col gap-2 sm:space-x-0 pt-2">
              <Button asChild className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-2">
                <a href={whatsappUrl} target="_blank" rel="noreferrer">
                  <MessageCircle className="h-4 w-4" />
                  Activar / Pagar por WhatsApp
                </a>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleAcknowledgeModal}
                className="w-full rounded-xl"
              >
                Entendido, continuar operando
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
