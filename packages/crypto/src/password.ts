import { hash, verify, type Options } from "@node-rs/argon2";

const opts: Options = {
  memoryCost: 19456, // 19 MiB (ASVS v5 mínimo)
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
  algorithm: 2, // Argon2id
};

export async function hashPassword(password: string): Promise<string> {
  return hash(password, opts);
}

export async function verifyPassword(data: { password: string; hash: string }): Promise<boolean> {
  try {
    return await verify(data.hash, data.password, opts);
  } catch {
    return false;
  }
}
