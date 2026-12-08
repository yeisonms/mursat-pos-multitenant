import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Genera un UUID v4 compatible tanto en contextos seguros (HTTPS / localhost)
 * como en accesos por IP de red local HTTP (donde `crypto.randomUUID` es undefined).
 */
export function generateUUID(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Copia texto al portapapeles de forma segura tanto en HTTPS/localhost
 * como en accesos HTTP por IP de red local (ej. 192.168.1.x:8080) o dentro de modales Radix.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && typeof navigator.clipboard?.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Continuar al respaldo compatible con contextos HTTP no seguros
    }
  }

  if (typeof document === "undefined") return false;

  const container =
    (document.activeElement instanceof Element
      ? document.activeElement.closest('[role="dialog"]')
      : null) || document.body;

  if (!container) return false;

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  textarea.style.opacity = "0";

  container.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    container.removeChild(textarea);
  }
}

const STRICT_EMAIL_REGEX = /^[^\s@,;"'<>()]+@[^\s@,;"'<>()]+\.[^\s@,;"'<>()]{2,}$/;

export function isValidEmail(email: string): boolean {
  return STRICT_EMAIL_REGEX.test(email.trim());
}

/**
 * Extrae el mensaje real de error desde una Edge Function de Supabase cuando responde 4xx/5xx
 * (en @supabase/supabase-js v2, `data` viene null y el JSON queda dentro de `error.context`).
 */
export async function extractEdgeFunctionError(
  error: unknown,
  data?: Record<string, unknown> | null,
  fallback = "Ocurrió un error al comunicarse con el servidor"
): Promise<string> {
  if (data && typeof data.error === "string" && data.error.trim()) {
    return data.error;
  }

  const errObj = error as { message?: string; context?: Response } | null | undefined;
  if (errObj?.context && typeof errObj.context.clone === "function") {
    try {
      const json = await errObj.context.clone().json();
      if (json && typeof json.error === "string" && json.error.trim()) {
        return json.error;
      }
      if (json && typeof json.message === "string" && json.message.trim()) {
        return json.message;
      }
    } catch {
      // Continuar con texto o mensaje estándar
    }
  }

  return errObj?.message || fallback;
}

