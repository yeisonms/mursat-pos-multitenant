export function buildPasswordResetRedirectUrl(
  origin: string,
  slug?: string | null
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const cleanSlug = slug?.trim().toLowerCase();
  if (cleanSlug) {
    return `${cleanOrigin}/reset-password?slug=${encodeURIComponent(cleanSlug)}`;
  }
  return `${cleanOrigin}/reset-password`;
}

export function hasRecoveryParamsInUrl(search: string, hash: string): boolean {
  const searchParams = new URLSearchParams(search);
  const hashClean = hash.startsWith("#") ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(hashClean);

  return (
    searchParams.get("type") === "recovery" ||
    hashParams.get("type") === "recovery" ||
    Boolean(searchParams.get("token_hash") && searchParams.get("type") === "recovery")
  );
}

export function parseRecoveryErrorFromUrl(
  search: string,
  hash: string
): string | null {
  const searchParams = new URLSearchParams(search);
  const hashClean = hash.startsWith("#") ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(hashClean);

  const errorCode =
    searchParams.get("error_code") || hashParams.get("error_code");
  const errorDesc =
    searchParams.get("error_description") || hashParams.get("error_description");
  const error = searchParams.get("error") || hashParams.get("error");

  if (!error && !errorCode && !errorDesc) return null;

  const combined = `${errorCode ?? ""} ${errorDesc ?? ""} ${error ?? ""}`.toLowerCase();
  if (combined.includes("expired") || combined.includes("otp_expired")) {
    return "El enlace de recuperación expiró o ya fue utilizado. Solicita uno nuevo.";
  }
  if (combined.includes("access_denied") || combined.includes("invalid")) {
    return "El enlace de recuperación no es válido o ya fue usado. Solicita uno nuevo.";
  }
  return errorDesc || "No se pudo validar el enlace de recuperación.";
}

export function validateNewPasswordPair(
  password: string,
  confirmPassword: string
): string | null {
  if (!password || password.length < 6) {
    return "La nueva contraseña debe tener al menos 6 caracteres.";
  }
  if (password !== confirmPassword) {
    return "Las contraseñas no coinciden.";
  }
  return null;
}

export function mapAuthRecoveryError(message?: string | null): string {
  const raw = (message ?? "").trim();
  const lower = raw.toLowerCase();

  if (!raw) {
    return "No se pudo procesar la solicitud de recuperación.";
  }
  if (
    lower.includes("rate limit") ||
    lower.includes("over_email_send_rate_limit") ||
    lower.includes("security purposes") ||
    lower.includes("too many requests")
  ) {
    return "Límite de envío de correos alcanzado temporalmente. Espera unos minutos o configura un servidor SMTP propio en Supabase (Resend / Brevo / Gmail).";
  }
  if (lower.includes("new password should be different")) {
    return "La nueva contraseña debe ser diferente a la contraseña actual.";
  }
  if (lower.includes("weak password") || lower.includes("at least")) {
    return "La contraseña debe tener al menos 6 caracteres.";
  }
  if (lower.includes("expired") || lower.includes("invalid")) {
    return "El enlace expiró o ya fue utilizado. Solicita un nuevo correo de recuperación.";
  }
  return raw;
}
