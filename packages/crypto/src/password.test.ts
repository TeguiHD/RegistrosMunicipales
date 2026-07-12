import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

describe("password (argon2id)", () => {
  it("hashea y verifica correctamente", async () => {
    const hash = await hashPassword("S3creto-Iquique!");
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword({ password: "S3creto-Iquique!", hash })).toBe(true);
    expect(await verifyPassword({ password: "incorrecta", hash })).toBe(false);
  });
});
