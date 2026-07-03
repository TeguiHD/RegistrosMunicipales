import { createHmac } from "node:crypto";

export function blindIndex(value: string, hmacKey: Buffer): string {
  return createHmac("sha256", hmacKey).update(value.trim().toLowerCase()).digest("base64url");
}
