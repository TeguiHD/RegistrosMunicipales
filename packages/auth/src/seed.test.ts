import { describe, it, expect } from "vitest";
import { seed } from "./seed.js";

describe("seed", () => {
  it("es idempotente: dos corridas no duplican Iquique", async () => {
    const a = await seed();
    const b = await seed();
    expect(a.tenantId).toBe(b.tenantId);
    expect(a.adminEmail).toBe(b.adminEmail);
  });
});
