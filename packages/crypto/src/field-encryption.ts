import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGO = "aes-256-gcm";
const DEK_LENGTH = 32;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const b64 = (b: Buffer): string => b.toString("base64url");
const unb64 = (s: string): Buffer => Buffer.from(s, "base64url");

function assertDekValida(dek: Buffer): void {
  if (dek.length !== DEK_LENGTH) throw new Error("DEK inválida: se requieren 32 bytes");
}

/**
 * Cifra un campo con AES-256-GCM.
 *
 * `aad` (datos autenticados adicionales) liga el ciphertext a su contexto
 * (p.ej. `tenantId:tabla:columna:filaId`) e impide trasplantar ciphertexts
 * entre campos/filas: para descifrar hay que entregar el mismo `aad`. El AAD
 * no se guarda en el payload (`iv.ct.tag`) — quien descifra debe conocerlo.
 */
export function encryptField(plaintext: string, dek: Buffer, aad?: string): string {
  assertDekValida(dek);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGO, dek, iv);
  if (aad !== undefined) cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${b64(iv)}.${b64(ct)}.${b64(tag)}`;
}

export function decryptField(payload: string, dek: Buffer, aad?: string): string {
  assertDekValida(dek);
  const parts = payload.split(".");
  if (parts.length !== 3) throw new Error("payload cifrado inválido");
  const [ivS, ctS, tagS] = parts;
  if (!ivS || !ctS || !tagS) throw new Error("payload cifrado inválido");
  const iv = unb64(ivS);
  const tag = unb64(tagS);
  if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
    throw new Error("payload cifrado inválido");
  }
  const decipher = createDecipheriv(ALGO, dek, iv);
  if (aad !== undefined) decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);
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
