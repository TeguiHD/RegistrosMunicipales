import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGO = "aes-256-gcm";
const b64 = (b: Buffer): string => b.toString("base64url");
const unb64 = (s: string): Buffer => Buffer.from(s, "base64url");

export function encryptField(plaintext: string, dek: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, dek, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${b64(iv)}.${b64(ct)}.${b64(tag)}`;
}

export function decryptField(payload: string, dek: Buffer): string {
  const [ivS, ctS, tagS] = payload.split(".");
  if (!ivS || !ctS || !tagS) throw new Error("payload cifrado inválido");
  const decipher = createDecipheriv(ALGO, dek, unb64(ivS));
  decipher.setAuthTag(unb64(tagS));
  return Buffer.concat([decipher.update(unb64(ctS)), decipher.final()]).toString("utf8");
}

export interface KmsClient {
  generateDek(): Promise<{ dek: Buffer; wrapped: string }>;
  unwrapDek(wrapped: string): Promise<Buffer>;
}

// Impl de desarrollo: envuelve la DEK con la KEK usando el mismo AEAD.
// En producción se reemplaza por AWS KMS / Cloud KMS / Key Vault.
export function createLocalKms(kek: Buffer): KmsClient {
  return {
    async generateDek() {
      const dek = randomBytes(32);
      return { dek, wrapped: encryptField(dek.toString("base64"), kek) };
    },
    async unwrapDek(wrapped: string) {
      return Buffer.from(decryptField(wrapped, kek), "base64");
    },
  };
}
