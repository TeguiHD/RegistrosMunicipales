import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy } from "./proxy";

describe("Content Security Policy", () => {
  it("usa nonce y bloquea handlers inline en producción", () => {
    const policy = buildContentSecurityPolicy("nonce-seguro", false);

    expect(policy).toContain(
      "script-src 'self' 'nonce-nonce-seguro' 'strict-dynamic'",
    );
    expect(policy).toContain("script-src-attr 'none'");
    expect(policy).toContain("frame-src 'none'");
    expect(policy).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it("limita unsafe-eval al entorno de desarrollo", () => {
    expect(buildContentSecurityPolicy("dev", true)).toContain("'unsafe-eval'");
  });
});
