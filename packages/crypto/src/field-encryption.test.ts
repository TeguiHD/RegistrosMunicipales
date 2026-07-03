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

  it("KMS local falla al desenvolver la DEK con una KEK distinta", async () => {
    const kms1 = createLocalKms(randomBytes(32));
    const { wrapped } = await kms1.generateDek();
    const kms2 = createLocalKms(randomBytes(32));
    await expect(kms2.unwrapDek(wrapped)).rejects.toThrow();
  });
});

describe("field encryption — AAD (contexto)", () => {
  it("cifra y descifra round-trip con el mismo AAD", () => {
    const dek = randomBytes(32);
    const aad = "tenant-1:personas:rut:42";
    const enc = encryptField("12.345.678-9", dek, aad);
    expect(decryptField(enc, dek, aad)).toBe("12.345.678-9");
  });

  it("falla al descifrar con un AAD distinto al usado para cifrar", () => {
    const dek = randomBytes(32);
    const enc = encryptField("dato", dek, "tenant-1:personas:rut:42");
    expect(() => decryptField(enc, dek, "tenant-1:personas:rut:99")).toThrow();
  });

  it("falla al descifrar sin AAD cuando se cifró con AAD", () => {
    const dek = randomBytes(32);
    const enc = encryptField("dato", dek, "tenant-1:personas:rut:42");
    expect(() => decryptField(enc, dek)).toThrow();
  });
});

describe("field encryption — validaciones", () => {
  it("falla si se manipula un byte del tag (con la DEK correcta)", () => {
    const dek = randomBytes(32);
    const enc = encryptField("dato sensible", dek);
    const [ivS, ctS, tagS] = enc.split(".") as [string, string, string];
    const tagBuf = Buffer.from(tagS, "base64url");
    tagBuf[0] = (tagBuf[0] ?? 0) ^ 0xff;
    const tampered = `${ivS}.${ctS}.${tagBuf.toString("base64url")}`;
    expect(() => decryptField(tampered, dek)).toThrow();
  });

  it("falla si se manipula el ciphertext", () => {
    const dek = randomBytes(32);
    const enc = encryptField("dato sensible", dek);
    const [ivS, ctS, tagS] = enc.split(".") as [string, string, string];
    const ctBuf = Buffer.from(ctS, "base64url");
    ctBuf[0] = (ctBuf[0] ?? 0) ^ 0xff;
    const tampered = `${ivS}.${ctBuf.toString("base64url")}.${tagS}`;
    expect(() => decryptField(tampered, dek)).toThrow();
  });

  it("falla con un payload truncado (2 segmentos)", () => {
    const dek = randomBytes(32);
    const enc = encryptField("dato", dek);
    const [ivS, ctS] = enc.split(".");
    expect(() => decryptField(`${ivS}.${ctS}`, dek)).toThrow("payload cifrado inválido");
  });

  it("falla con un payload de 4 segmentos", () => {
    const dek = randomBytes(32);
    const enc = encryptField("dato", dek);
    expect(() => decryptField(`${enc}.extra`, dek)).toThrow("payload cifrado inválido");
  });

  it("falla con una DEK de 16 bytes", () => {
    const dek16 = randomBytes(16);
    expect(() => encryptField("dato", dek16)).toThrow("DEK inválida: se requieren 32 bytes");

    const dek32 = randomBytes(32);
    const enc = encryptField("dato", dek32);
    expect(() => decryptField(enc, dek16)).toThrow("DEK inválida: se requieren 32 bytes");
  });
});
