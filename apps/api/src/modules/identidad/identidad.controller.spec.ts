import { describe, expect, it } from "vitest";
import { isPublicSignUpBlocked } from "./identidad.controller.js";

describe("signup HTTP público", () => {
  it.each([
    "/api/auth/sign-up/email",
    "/api/auth/SIGN-UP/email",
    "/api/auth/sign-up%2Femail",
  ])("lo bloquea en producción: %s", (path) => {
    expect(isPublicSignUpBlocked("production", "POST", path)).toBe(true);
  });

  it("no bloquea sign-in ni la provisión local de tests", () => {
    expect(
      isPublicSignUpBlocked("production", "POST", "/api/auth/sign-in/email"),
    ).toBe(false);
    expect(
      isPublicSignUpBlocked("test", "POST", "/api/auth/sign-up/email"),
    ).toBe(false);
  });
});
