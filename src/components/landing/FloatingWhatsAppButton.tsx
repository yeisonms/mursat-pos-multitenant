import { MessageCircle } from "lucide-react";

interface FloatingWhatsAppButtonProps {
  onClick: () => void;
  label?: string;
}

/**
 * Acceso directo flotante a WhatsApp comercial en la landing y páginas de sector.
 * En móvil se muestra compacto para no tapar el contenido principal.
 */
export function FloatingWhatsAppButton({
  onClick,
  label = "¿Dudas? Escríbenos",
}: FloatingWhatsAppButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white px-4 py-3 sm:px-5 sm:py-3.5 shadow-xl shadow-[#25D366]/35 font-bold text-sm transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F4B]"
    >
      <MessageCircle className="h-5 w-5 shrink-0 fill-current" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
