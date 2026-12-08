import { describe, it, expect, vi, afterEach } from "vitest";
import { generateUUID, copyToClipboard } from "@/lib/utils";

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("generateUUID", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("generates a valid UUID v4 in standard environments", () => {
    const id = generateUUID();
    expect(id).toMatch(UUID_V4_REGEX);
  });

  it("falls back cleanly when crypto.randomUUID is unavailable (HTTP LAN context)", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto),
    });
    const id = generateUUID();
    expect(id).toMatch(UUID_V4_REGEX);
  });

  it("copies text using execCommand fallback when navigator.clipboard is unavailable (HTTP LAN)", async () => {
    vi.stubGlobal("navigator", {});
    const execSpy = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", {
      value: execSpy,
      configurable: true,
    });

    const ok = await copyToClipboard("http://192.168.1.8:8080/login/heladeria-polar");
    expect(ok).toBe(true);
    expect(execSpy).toHaveBeenCalledWith("copy");
  });
});
