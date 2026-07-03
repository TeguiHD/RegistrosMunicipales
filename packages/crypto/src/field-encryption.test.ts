import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { encryptField, decryptField, createLocalKms } from "./field-encryption.js";

describe("field encryption (AES-256-GCM)", () => {
  it("cifra y descifra round-trip", () => {
    const dek = randomBytes(32);
    const enc = encryptField("12.345.678-9", dek);
    expect(enc).not.toContain("12.345.678-9");
    expect(decryptField(enc, dek)).toBe("12.345.678-9");
  });

  it("falla al descifrar con DEK equivocada", () => {
    const enc = encryptField("dato", randomBytes(32));
    expect(() => decryptField(enc, randomBytes(32))).toThrow();
  });

  it("KMS local envuelve/desenvuelve la DEK", async () => {
    const kms = createLocalKms(randomBytes(32));
    const { dek, wrapped } = await kms.generateDek();
    const unwrapped = await kms.unwrapDek(wrapped);
    expect(unwrapped.equals(dek)).toBe(true);
  });
});
