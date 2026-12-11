import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics";

interface DemoTransferRow {
  id: string;
  orderNumber: number;
  time: string;
  channel: "Mostrador" | "Domicilio";
  customer: string;
  wallet: "Nequi" | "Bancolombia";
  amount: number;
  reference: string;
  deltaMinutes: number;
  matchable: boolean;
}

const DEMO_TRANSFER_ROWS: DemoTransferRow[] = [
  {
    id: "t1",
    orderNumber: 15283,
    time: "21:30",
    channel: "Mostrador",
    customer: "Camila Rojas",
    wallet: "Nequi",
    amount: 36000,
    reference: "M27431001",
    deltaMinutes: 1,
    matchable: true,
  },
  {
    id: "t2",
    orderNumber: 15281,
    time: "21:33",
    channel: "Domicilio",
    customer: "Andrés Mejía",
    wallet: "Nequi",
    amount: 27000,
    reference: "M27480748",
    deltaMinutes: 0,
    matchable: true,
  },
  {
    id: "t3",
    orderNumber: 15280,
    time: "21:38",
    channel: "Mostrador",
    customer: "Laura Díaz",
    wallet: "Bancolombia",
    amount: 45000,
    reference: "B99410218",
    deltaMinutes: 2,
    matchable: true,
  },
  {
    id: "t4",
    orderNumber: 15279,
    time: "21:44",
    channel: "Domicilio",
    customer: "Pedido Web #15279",
    wallet: "Nequi",
    amount: 34000,
    reference: "Sin notificación",
    deltaMinutes: 0,
    matchable: false,
  },
];

function formatCop(value: number): string {
  return `$${Math.round(value).toLocaleString("es-CO")}`;
}

interface TransferYaShowcaseProps {
  onRequestDemo: (context?: string) => void;
  hideLearnMoreLink?: boolean;
}

/**
 * Pilar estrella en la landing: conexión nativa Muvendi × transferYA con
 * simulador interactivo de conciliación 1 a 1 (datos ficticios) y modelo comercial claro.
 */
export function TransferYaShowcase({
  onRequestDemo,
  hideLearnMoreLink = false,
}: TransferYaShowcaseProps) {
  const [hasReconciled, setHasReconciled] = useState(false);

  const handleRunCross = () => {
    setHasReconciled(true);
    trackEvent("transferya_demo_reconcile", {
      total_orders: DEMO_TRANSFER_ROWS.length,
      matched_orders: 3,
    });
  };

  const verifiedCount = hasReconciled ? 3 : 1;
  const verifiedAmount = hasReconciled ? 108000 : 36000;
  const pendingCount = DEMO_TRANSFER_ROWS.length - verifiedCount;
  const pendingAmount = 142000 - verifiedAmount;

  return (
    <div
      id="transferya"
      className="rounded-3xl bg-[#0B1F4B] text-white p-6 sm:p-10 lg:p-12 relative overflow-hidden shadow-2xl shadow-[#0B1F4B]/20"
    >
      <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-violet-600/25 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-[#00C9C4]/20 blur-3xl pointer-events-none" />

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Columna izquierda: Propuesta de valor + precios combo */}
        <div className="lg:col-span-5 space-y-5">
          <Badge className="bg-violet-500/20 text-[#00C9C4] hover:bg-violet-500/20 border border-[#00C9C4]/40 px-3 py-1 text-xs font-extrabold">
            <Smartphone className="h-3.5 w-3.5 mr-1.5" />
            Protege las ventas de tu negocio · Muvendi × transferYA
          </Badge>

          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white">
            Un comprobante no siempre significa que te pagaron.
          </h2>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Con <strong className="text-white">Muvendi</strong> y{" "}
            <strong className="text-[#00C9C4]">transferYA</strong> verificas cada transferencia de
            Nequi, Daviplata o banco antes de entregar tus productos o al cerrar caja, sin depender
            de nadie más ni revisar pantallazos a mano.
          </p>

          <ul className="space-y-2.5 text-sm text-slate-200">
            {[
              "Reduce el riesgo de comprobantes falsos en mostrador y domicilios",
              "Evita depender de otra persona para confirmar si la plata sí entró",
              "Cruce automático 1 a 1 por monto, hora exacta y referencia bancaria",
              "100% seguro: funciona sin pedirte jamás las claves de tu banco ni de Nequi",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#00C9C4] mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {/* Oferta comercial clara por plan */}
          <div className="rounded-2xl bg-white/10 border border-white/15 p-4 space-y-2.5 backdrop-blur-sm">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#00C9C4]">
              Actívalo en tu plan Muvendi
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-[#0B1F4B]/60 border border-white/10 p-2.5">
                <p className="font-bold text-slate-300">Plan Esencial</p>
                <p className="font-extrabold text-white mt-0.5">Cuenta aparte</p>
              </div>
              <div className="rounded-xl bg-[#0065FF]/35 border border-[#00C9C4]/50 p-2.5">
                <p className="font-bold text-[#00C9C4]">Combo Plan Pro ⭐</p>
                <p className="font-extrabold text-white mt-0.5">+$20.000 / mes</p>
              </div>
              <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 p-2.5">
                <p className="font-bold text-emerald-300">Empresarial</p>
                <p className="font-extrabold text-white mt-0.5">¡Incluido gratis!</p>
              </div>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              Un solo comprobante falso de $50.000 cuesta más que dos meses del combo en Plan Pro.
            </p>
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <Button
              size="lg"
              onClick={() => onRequestDemo("Combo Muvendi + transferYA")}
              className="min-h-11 h-auto py-2.5 px-5 rounded-xl text-sm sm:text-[15px] font-bold bg-[#00C9C4] hover:bg-[#00b5b0] text-[#0B1F4B] shadow-lg shadow-[#00C9C4]/25 gap-2"
            >
              Activar Muvendi + transferYA
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Button>
            {!hideLearnMoreLink && (
              <Link
                to="/transferya"
                className="inline-flex items-center justify-center gap-1.5 min-h-11 py-2.5 px-4 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs sm:text-sm font-bold text-white transition-colors text-center"
              >
                <span>Conoce cómo funciona transferYA</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />
              </Link>
            )}
          </div>
        </div>

        {/* Columna derecha: Simulador interactivo inspirado en la pantalla real */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl bg-white text-slate-900 shadow-2xl overflow-hidden border border-white/20">
            {/* Barra superior estilo modal de conciliación */}
            <div className="bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#4F46E5] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5 truncate">
                  <ShieldCheck className="h-4 w-4 text-[#00C9C4] shrink-0" />
                  Conciliación Nocturna (Muvendi × transferYA)
                </p>
                <p className="text-[10px] sm:text-[11px] text-violet-100">
                  Cruce 1 a 1 contra notificaciones reales recibidas · Simulador interactivo
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {hasReconciled && (
                  <button
                    type="button"
                    onClick={() => setHasReconciled(false)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reiniciar
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRunCross}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#0B1F4B] hover:bg-[#F1F6FC] px-3 py-1.5 text-xs font-extrabold shadow-sm transition-colors"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-[#6D28D9] ${hasReconciled ? "" : ""}`} />
                  {hasReconciled ? "Cruce ejecutado" : "Cruzar 1 a 1"}
                </button>
              </div>
            </div>

            {/* 3 KPIs estilo pantalla real */}
            <div className="p-3.5 sm:p-4 space-y-3 bg-slate-50/70">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500 truncate">
                    Total Transf.
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-[#0B1F4B] tabular-nums">
                    $142.000
                  </p>
                  <span className="inline-block text-[10px] font-semibold text-slate-500">
                    4 pedidos
                  </span>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 sm:p-3">
                  <p className="text-[10px] font-bold uppercase text-emerald-800 truncate">
                    Verificados 1:1
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-emerald-700 tabular-nums">
                    {formatCop(verifiedAmount)}
                  </p>
                  <span className="inline-block rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[10px] font-bold">
                    {verifiedCount} de 4
                  </span>
                </div>

                <div
                  className={`rounded-xl border p-2.5 sm:p-3 ${
                    hasReconciled
                      ? "border-amber-200 bg-amber-50/80"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase text-amber-800 truncate">
                    Por Revisar
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-amber-700 tabular-nums">
                    {formatCop(pendingAmount)}
                  </p>
                  <span className="inline-block text-[10px] font-bold text-amber-700">
                    {hasReconciled ? "1 sin soporte ⚠️" : `${pendingCount} pendientes`}
                  </span>
                </div>
              </div>

              {/* Lista de cruces */}
              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
                {DEMO_TRANSFER_ROWS.map((row, idx) => {
                  const isVerified = idx === 0 || (hasReconciled && row.matchable);
                  const isAlert = hasReconciled && !row.matchable;

                  return (
                    <div
                      key={row.id}
                      className={`px-3 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors ${
                        isVerified
                          ? "border-l-4 border-l-emerald-500 bg-white"
                          : isAlert
                          ? "border-l-4 border-l-amber-500 bg-amber-50/50"
                          : "border-l-4 border-l-slate-300 bg-slate-50/50"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-[#0B1F4B]">
                            #{row.orderNumber}
                          </span>
                          <span className="font-semibold text-slate-700 truncate">
                            {row.customer}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                            {row.channel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                          <span className="font-semibold text-violet-700">{row.wallet}</span>
                          <span>· {row.time} COT</span>
                          {isVerified && (
                            <span className="font-mono text-[10px] text-slate-500">
                              · Ref: {row.reference} (Δ {row.deltaMinutes} min)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 flex items-center gap-2.5">
                        <span className="font-extrabold text-[#0B1F4B] tabular-nums">
                          {formatCop(row.amount)}
                        </span>
                        {isVerified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-extrabold">
                            <CheckCircle2 className="h-3 w-3" />
                            Auto 1:1
                          </span>
                        ) : isAlert ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-extrabold">
                            <AlertTriangle className="h-3 w-3" />
                            Sin pago
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 text-slate-700 px-2 py-0.5 text-[10px] font-bold">
                            Pendiente
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {!hasReconciled && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-violet-50 border border-violet-200 px-3 py-2 text-[11px] text-violet-900">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Sparkles className="h-3.5 w-3.5 text-[#6D28D9] shrink-0" />
                    Haz clic en «Cruzar 1 a 1» arriba para ver cómo concilia tus transferencias.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
