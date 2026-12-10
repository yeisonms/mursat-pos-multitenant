import { ShieldCheck, FileText } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BRAND } from "@/config/brand";

export type LegalModalType = "terms" | "privacy" | null;

interface LegalDialogsProps {
  openType: LegalModalType;
  onClose: () => void;
}

/**
 * Modales informativos de Términos y Condiciones y Política de Privacidad / Tratamiento de Datos
 * (Ley 1581 de 2012 — Colombia) para Muvendi by MurSat Solutions.
 */
export function LegalDialogs({ openType, onClose }: LegalDialogsProps) {
  return (
    <Dialog open={openType !== null} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl">
        {openType === "terms" ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#0B1F4B]">
                <FileText className="h-5 w-5 text-[#0065FF]" />
                Términos y Condiciones de Uso — Muvendi
              </DialogTitle>
              <DialogDescription>
                Operado por MurSat Solutions · Última actualización: 2026
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
              <p>
                <strong>1. Objeto del servicio:</strong> {BRAND.productName} es una plataforma SaaS
                en la nube para gestión comercial, punto de venta (POS), control de inventarios,
                clientes, créditos, proveedores y tienda online operada por{" "}
                <strong>MurSat Solutions</strong>.
              </p>
              <p>
                <strong>2. Planes y pagos:</strong> Las suscripciones se facturan de forma mensual,
                trimestral o anual en pesos colombianos (COP) sin cláusulas de permanencia. El
                comercio puede solicitar cambio de plan o cancelación antes del siguiente ciclo de
                facturación.
              </p>
              <p>
                <strong>3. Propiedad de la información:</strong> Todos los datos de productos,
                ventas, clientes, créditos, proveedores e inventario registrados pertenecen
                exclusivamente al comercio titular de la cuenta. En caso de cancelación, el cliente
                puede exportar sus registros antes del cierre definitivo.
              </p>
              <p>
                <strong>4. Alcance contable y tributario:</strong> Los comprobantes 80/58 mm
                emitidos por Muvendi son recibos internos de control comercial y no constituyen
                facturación electrónica DIAN. Cada comercio es responsable de sus obligaciones
                tributarias vigentes.
              </p>
              <p>
                <strong>5. Soporte y contacto:</strong> Para solicitudes comerciales o soporte
                técnico, escríbenos a{" "}
                <strong className="text-[#0B1F4B]">{BRAND.supportEmail}</strong> o vía WhatsApp al{" "}
                <strong className="text-[#0B1F4B]">+57 {BRAND.supportWhatsapp}</strong>.
              </p>
            </div>
          </>
        ) : openType === "privacy" ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#0B1F4B]">
                <ShieldCheck className="h-5 w-5 text-[#00C9C4]" />
                Política de Privacidad y Tratamiento de Datos Personales
              </DialogTitle>
              <DialogDescription>
                Cumplimiento Ley 1581 de 2012 (Colombia) · Muvendi by MurSat Solutions
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
              <p>
                <strong>1. Responsable del tratamiento:</strong> MurSat Solutions, titular de la
                plataforma <strong>{BRAND.productName}</strong> ({BRAND.domain}), es responsable del
                tratamiento de los datos recolectados para la prestación del servicio SaaS y
                atención comercial.
              </p>
              <p>
                <strong>2. Aislamiento y seguridad:</strong> La información operativa de cada
                negocio se almacena en la nube con aislamiento estricto por negocio (Row Level
                Security multi-tenant), cifrado en tránsito (HTTPS/TLS) y control de accesos por
                rol de usuario.
              </p>
              <p>
                <strong>3. Finalidad:</strong> Los datos de contacto suministrados en solicitudes de
                demo o soporte se utilizan únicamente para atender consultas comerciales, configurar
                la cuenta y prestar soporte técnico. Nunca vendemos ni cedemos bases de datos a
                terceros.
              </p>
              <p>
                <strong>4. Derechos del titular:</strong> Puedes conocer, actualizar, rectificar o
                solicitar la supresión de tus datos personales en cualquier momento escribiendo a{" "}
                <strong className="text-[#0B1F4B]">{BRAND.supportEmail}</strong>.
              </p>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
