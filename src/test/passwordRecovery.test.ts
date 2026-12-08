import { describe, expect, it } from "vitest";
import {
  buildPasswordResetRedirectUrl,
  hasRecoveryParamsInUrl,
  parseRecoveryErrorFromUrl,
  validateNewPasswordPair,
  mapAuthRecoveryError,
} from "@/lib/passwordRecovery";

describe("passwordRecovery helpers", () => {
  it("builds white-label redirect URL preserving tenant slug when provided", () => {
    expect(buildPasswordResetRedirectUrl("https://pos.mursat.com/", "Aura-Cosmeticos")).toBe(
      "https://pos.mursat.com/reset-password?slug=aura-cosmeticos"
    );
    expect(buildPasswordResetRedirectUrl("https://pos.mursat.com", null)).toBe(
      "https://pos.mursat.com/reset-password"
    );
  });

  it("detects Supabase recovery params in both query string and hash", () => {
    expect(hasRecoveryParamsInUrl("?type=recovery&token_hash=abc", "")).toBe(true);
    expect(hasRecoveryParamsInUrl("", "#access_token=jwt&type=recovery")).toBe(true);
    expect(hasRecoveryParamsInUrl("?forgot=1", "")).toBe(false);
  });

  it("parses expired and invalid recovery link errors into Spanish messages", () => {
    expect(
      parseRecoveryErrorFromUrl("", "#error=access_denied&error_code=otp_expired")
    ).toContain("expiró");
    expect(
      parseRecoveryErrorFromUrl("?error=invalid_request", "")
    ).toContain("no es válido");
    expect(parseRecoveryErrorFromUrl("", "")).toBeNull();
  });

  it("validates matching passwords with minimum length of 6 characters", () => {
    expect(validateNewPasswordPair("12345", "12345")).toContain("6 caracteres");
    expect(validateNewPasswordPair("abcdef", "abcdeg")).toContain("no coinciden");
    expect(validateNewPasswordPair("Mursat2026!", "Mursat2026!")).toBeNull();
  });

  it("maps Supabase rate limit and password errors cleanly", () => {
    expect(mapAuthRecoveryError("over_email_send_rate_limit")).toContain("SMTP");
    expect(mapAuthRecoveryError("New password should be different from the old password")).toContain(
      "diferente"
    );
  });
});
