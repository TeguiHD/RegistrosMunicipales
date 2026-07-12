# SP-1 Identidad & Multi-tenancy — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Autenticación con Better Auth (contraseñas argon2id), multi-tenancy real con RLS de PostgreSQL **probada por test**, los 10 roles con RBAC + scaffolding ABAC deny-by-default, paquete `crypto` (argon2id + envelope encryption) y bitácora `append-only` hash-chain, con seed del tenant Iquique + admin.

**Architecture:** El **tenant = `organization` de Better Auth** (extendida con campos municipales). El `activeOrganizationId` de la sesión es el `tenant_id` que se inyecta vía `SET LOCAL app.tenant_id` en cada transacción. La app se conecta con un rol de Postgres **sin superusuario ni BYPASSRLS** para que la RLS realmente aísle. Roles vía el access-control de Better Auth (RBAC); ABAC (departamento/zona) como guard adicional. Construye sobre SP-0.

**Tech Stack:** Better Auth 1.6.x (`drizzleAdapter`, plugin `organization`, `createAccessControl`), `@node-rs/argon2`, `node:crypto` (AES-256-GCM, HMAC-SHA256), Drizzle ORM 1.0.0-rc, PostgreSQL RLS, NestJS 11, Vitest.

> **Adaptación al entorno (2026-07-03, pre-ejecución):**
> 1. **Drizzle se mantiene en `1.0.0-rc.4`** — verificado en registry: el tag `latest` de npm sigue siendo 0.45.x, no existe 1.0.0 estable aún.
> 2. **`@better-auth/cli`**: el plan pedía `^1.6.0`, pero el CLI se versiona aparte del core; su última es **1.4.21** → usar `^1.4.21`. `better-auth` core `^1.6.0` (resuelve 1.6.23) confirmado.
> 3. Se agrega **Task 0** (migrar `salud` → `src/modules/` + retirar fixtures alfa/beta), decisión aprobada en el cierre de SP-0 y anunciada en `AGENTS.md`.
> 4. Se agrega **Task 11** (CI aplica migraciones + RLS antes de los tests): sin esto, las Tasks 5/6/8/10 dejan el CI rojo tras el merge, violando el criterio de cierre.
> 5. Entorno: contenedores vía Podman rootless (`DOCKER_HOST=unix:///run/user/1000/podman/podman.sock` para `docker compose`); `docker exec` del plan puede requerir `podman exec` o el DOCKER_HOST exportado.

## Global Constraints

- Hereda **todas** las restricciones globales de SP-0 (Node 24, pnpm, versiones piso, naming, Screaming Architecture, commits con trailer).
- **Better Auth:** versión `^1.6.0` (verificar última `1.6.x` con context7 al ejecutar; en jun-2026 la última verificada fue 1.6.23). API confirmada: `betterAuth({ database: drizzleAdapter(db,{provider:"pg"}), emailAndPassword:{ enabled:true, password:{ hash, verify } }, plugins:[organization({ ac, roles })] })`.
- **argon2id (ASVS v5 / RFC 9106):** `memoryCost: 19456` (KiB = 19 MiB), `timeCost: 2`, `parallelism: 1`, `outputLen: 32`, `algorithm: 2` (Argon2id). Nunca cifrado reversible ni hashes rápidos.
- **Cifrado de campo:** AES-256-GCM (AEAD) con DEK por tenant; blind index con HMAC-SHA256.
- **RLS:** la app NUNCA se conecta como superusuario. Rol `app_role` con `NOSUPERUSER NOBYPASSRLS`. `tenant_id` SIEMPRE desde la sesión verificada, nunca desde params del cliente.
- **Bitácora:** `append-only`. UPDATE/DELETE sobre la tabla de auditoría deben fallar a nivel de BD.
- **Los 10 roles:** `super_admin`, `admin_municipal`, `dpo`, `supervisor`, `operador`, `digitador`, `jefe_departamento`, `funcionario_terreno`, `consulta`, `integracion`.

---

## File Structure (mapa de decisiones)

| Path | Responsabilidad |
|---|---|
| `packages/crypto/src/password.ts` | `hashPassword` / `verifyPassword` (argon2id) |
| `packages/crypto/src/field-encryption.ts` | `encryptField` / `decryptField` (AES-256-GCM) + `KmsClient` |
| `packages/crypto/src/blind-index.ts` | `blindIndex` (HMAC-SHA256) para búsqueda exacta de campos cifrados |
| `packages/db/src/schema/auth.ts` | Schema de Better Auth (generado) + extensión municipal de `organization` |
| `packages/db/src/schema/departamento.ts` | Tabla de dominio representativa con `tenant_id` (prueba la RLS) |
| `packages/db/src/tenant-context.ts` | `withTenant(db, tenantId, fn)` — transacción + `SET LOCAL` |
| `packages/db/drizzle/0001_rls.sql` | Migración cruda: `app_role`, FORCE RLS, políticas |
| `packages/auth/src/permissions.ts` | `createAccessControl` + los 10 roles (RBAC) |
| `packages/auth/src/auth.ts` | Config `betterAuth` (drizzleAdapter + argon2id + organization) |
| `apps/api/src/modules/identidad/` | Monta el handler de Better Auth en NestJS |
| `apps/api/src/modules/autorizacion/` | Guard RBAC deny-by-default + scaffolding ABAC |
| `packages/db/src/seed.ts` | Seed idempotente: Iquique + admin_municipal |

---

### Task 0: Migrar `salud` a `src/modules/` y retirar fixtures de boundaries (adaptación post-SP-0)

**Files:**
- Move (git mv): `apps/api/src/salud/` → `apps/api/src/modules/salud/`
- Delete: `apps/api/src/modules/alfa/`, `apps/api/src/modules/beta/`
- Modify: `apps/api/src/app.module.ts` (ruta del import)

**Interfaces:**
- Produces: el dominio real `salud` queda gobernado por la regla `boundaries/entry-point` (patrón `src/modules/*`); desaparecen los fixtures sintéticos. `AGENTS.md` ya describe este estado final.

- [ ] **Step 1: Mover `salud` con `git mv` (historial preservado) y crear su `index.ts` público** que re-exporte `SaludModule`.
- [ ] **Step 2: Actualizar el import en `app.module.ts`** a `./modules/salud/index.js`.
- [ ] **Step 3: Borrar `modules/alfa` y `modules/beta`** (`git rm -r`).
- [ ] **Step 4: Verificación RED transitoria del boundary**: crear temporalmente `src/modules/tmp-check/index.ts` importando un internal de `salud` (p.ej. `../salud/salud.controller.js`), correr `pnpm lint` en `apps/api` y confirmar que FALLA con `boundaries/entry-point`; luego eliminar `tmp-check` y confirmar que PASA. Capturar ambas salidas.
- [ ] **Step 5: Pipeline completo verde**: `pnpm turbo lint typecheck build test` desde la raíz.
- [ ] **Step 6: Commit** — `refactor(api): migrar salud a src/modules y retirar fixtures de boundaries` con el trailer estándar.

---

### Task 1: Paquete `packages/crypto` — hashing argon2id (TDD)

**Files:**
- Create: `packages/crypto/package.json`, `packages/crypto/tsconfig.json`, `packages/crypto/eslint.config.mjs`, `packages/crypto/src/password.ts`, `packages/crypto/src/index.ts`
- Test: `packages/crypto/src/password.test.ts`

**Interfaces:**
- Produces:
  - `hashPassword(password: string): Promise<string>`
  - `verifyPassword(data: { password: string; hash: string }): Promise<boolean>`
  - (firmas compatibles con la opción `emailAndPassword.password` de Better Auth)

- [ ] **Step 1: Crear `packages/crypto/package.json`**

```json
{
  "name": "@plataforma/crypto",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "scripts": { "build": "tsc -p tsconfig.json", "lint": "eslint .", "typecheck": "tsc --noEmit", "test": "vitest run" },
  "dependencies": { "@node-rs/argon2": "^2.0.0" },
  "devDependencies": { "@plataforma/config": "workspace:*", "vitest": "^3.0.0", "eslint": "^9.0.0", "typescript": "^5.7.0" }
}
```

- [ ] **Step 2: Crear `tsconfig.json` y `eslint.config.mjs`**

`packages/crypto/tsconfig.json`:
```json
{ "extends": "@plataforma/config/tsconfig", "compilerOptions": { "rootDir": "src", "outDir": "dist" }, "include": ["src/**/*.ts"] }
```
`packages/crypto/eslint.config.mjs`:
```javascript
import base from "@plataforma/config/eslint";
export default base;
```

- [ ] **Step 3: Escribir el test que falla (`password.test.ts`)**

```typescript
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
```

- [ ] **Step 4: Ejecutar y verificar que falla**

Run: `cd packages/crypto && pnpm install && pnpm vitest run`
Expected: FAIL — `./password` no existe.

- [ ] **Step 5: Implementar `password.ts`**

```typescript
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
```

- [ ] **Step 6: Crear `index.ts`**

```typescript
export { hashPassword, verifyPassword } from "./password.js";
```

- [ ] **Step 7: Ejecutar y verificar que pasa**

Run: `cd packages/crypto && pnpm vitest run`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(crypto): hashing argon2id con parametros ASVS v5 (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: `packages/crypto` — cifrado de campo AES-256-GCM + blind index (TDD)

**Files:**
- Create: `packages/crypto/src/field-encryption.ts`, `packages/crypto/src/blind-index.ts`
- Modify: `packages/crypto/src/index.ts`
- Test: `packages/crypto/src/field-encryption.test.ts`, `packages/crypto/src/blind-index.test.ts`

**Interfaces:**
- Produces:
  - `encryptField(plaintext: string, dek: Buffer): string` (formato `iv.ciphertext.tag` en base64url)
  - `decryptField(payload: string, dek: Buffer): string`
  - `interface KmsClient { generateDek(): Promise<{ dek: Buffer; wrapped: string }>; unwrapDek(wrapped: string): Promise<Buffer> }`
  - `createLocalKms(kek: Buffer): KmsClient` (impl de dev; en prod se reemplaza por KMS real)
  - `blindIndex(value: string, hmacKey: Buffer): string`

- [ ] **Step 1: Escribir el test que falla (`field-encryption.test.ts`)**

```typescript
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
```

- [ ] **Step 2: Escribir el test que falla (`blind-index.test.ts`)**

```typescript
import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { blindIndex } from "./blind-index.js";

describe("blindIndex", () => {
  it("es determinista para la misma clave y valor", () => {
    const key = randomBytes(32);
    expect(blindIndex("12.345.678-9", key)).toBe(blindIndex("12.345.678-9", key));
  });
  it("cambia con la clave", () => {
    expect(blindIndex("x", randomBytes(32))).not.toBe(blindIndex("x", randomBytes(32)));
  });
});
```

- [ ] **Step 3: Ejecutar y verificar que fallan**

Run: `cd packages/crypto && pnpm vitest run`
Expected: FAIL — módulos inexistentes.

- [ ] **Step 4: Implementar `field-encryption.ts`**

```typescript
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
```

- [ ] **Step 5: Implementar `blind-index.ts`**

```typescript
import { createHmac } from "node:crypto";

export function blindIndex(value: string, hmacKey: Buffer): string {
  return createHmac("sha256", hmacKey).update(value.trim().toLowerCase()).digest("base64url");
}
```

- [ ] **Step 6: Actualizar `index.ts`**

```typescript
export { hashPassword, verifyPassword } from "./password.js";
export { encryptField, decryptField, createLocalKms, type KmsClient } from "./field-encryption.js";
export { blindIndex } from "./blind-index.js";
```

- [ ] **Step 7: Ejecutar y verificar que pasan**

Run: `cd packages/crypto && pnpm vitest run`
Expected: PASS (todos).

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(crypto): cifrado de campo AES-256-GCM + envelope KMS + blind index (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Schema de Better Auth + extensión municipal de `organization`

**Files:**
- Create: `packages/auth/package.json`, `packages/auth/tsconfig.json`, `packages/auth/eslint.config.mjs`, `packages/auth/src/permissions.ts`, `packages/auth/src/auth.ts`, `packages/auth/src/index.ts`
- Create: `packages/db/src/schema/auth.ts` (generado por la CLI de Better Auth, luego versionado)
- Modify: `packages/db/package.json` (script `auth:generate`)

**Interfaces:**
- Consumes: `@plataforma/crypto` (`hashPassword`, `verifyPassword`), `@plataforma/db` (instancia `db`).
- Produces:
  - `packages/auth` exporta `auth` (instancia de Better Auth) y `ac`, `roles`.
  - Schema de auth con tablas `user`, `session`, `account`, `verification`, `organization`, `member`, `invitation`; `organization` extendida con `comuna` y `region`.

- [ ] **Step 1: Crear `packages/auth/permissions.ts` con los 10 roles (RBAC)**

```typescript
import { createAccessControl } from "better-auth/plugins/access";

// Recursos del dominio y acciones permitidas (se amplía en SP-2+).
export const statements = {
  alerta: ["crear", "leer", "actualizar", "asignar", "cerrar", "derivar"],
  usuario: ["crear", "leer", "actualizar", "desactivar"],
  catalogo: ["leer", "gestionar"],
  cumplimiento: ["leer", "gestionar_arco", "gestionar_brecha"],
  auditoria: ["leer"],
} as const;

export const ac = createAccessControl(statements);

export const roles = {
  super_admin: ac.newRole({
    alerta: ["crear", "leer", "actualizar", "asignar", "cerrar", "derivar"],
    usuario: ["crear", "leer", "actualizar", "desactivar"],
    catalogo: ["leer", "gestionar"], cumplimiento: ["leer", "gestionar_arco", "gestionar_brecha"], auditoria: ["leer"],
  }),
  admin_municipal: ac.newRole({
    alerta: ["crear", "leer", "actualizar", "asignar", "cerrar", "derivar"],
    usuario: ["crear", "leer", "actualizar", "desactivar"], catalogo: ["leer", "gestionar"], auditoria: ["leer"],
  }),
  dpo: ac.newRole({ cumplimiento: ["leer", "gestionar_arco", "gestionar_brecha"], auditoria: ["leer"], alerta: ["leer"] }),
  supervisor: ac.newRole({ alerta: ["leer", "actualizar", "asignar", "cerrar", "derivar"], catalogo: ["leer"] }),
  operador: ac.newRole({ alerta: ["leer", "actualizar", "asignar"], catalogo: ["leer"] }),
  digitador: ac.newRole({ alerta: ["crear", "leer", "actualizar"], catalogo: ["leer"] }),
  jefe_departamento: ac.newRole({ alerta: ["leer", "actualizar", "asignar"], catalogo: ["leer"] }),
  funcionario_terreno: ac.newRole({ alerta: ["leer", "actualizar"] }),
  consulta: ac.newRole({ alerta: ["leer"], catalogo: ["leer"] }),
  integracion: ac.newRole({ alerta: ["crear"] }),
} as const;
```

- [ ] **Step 2: Crear `packages/auth/auth.ts`**

```typescript
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { hashPassword, verifyPassword } from "@plataforma/crypto";
import { createDbClient } from "@plataforma/db";
import { ac, roles } from "./permissions.js";

const url = process.env.DATABASE_URL ?? "postgres://alertas:alertas_dev@localhost:5432/alertas";
const { db } = createDbClient(url);

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg" }),
  emailAndPassword: { enabled: true, password: { hash: hashPassword, verify: verifyPassword } },
  plugins: [
    organization({
      ac,
      roles,
      schema: { organization: { additionalFields: { comuna: { type: "string" }, region: { type: "string" } } } },
    }),
  ],
});

export type Auth = typeof auth;
```

- [ ] **Step 3: Crear `packages/auth/index.ts` y configs**

`packages/auth/index.ts`:
```typescript
export { auth, type Auth } from "./auth.js";
export { ac, roles, statements } from "./permissions.js";
```
`packages/auth/package.json`:
```json
{
  "name": "@plataforma/auth",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "scripts": { "build": "tsc -p tsconfig.json", "lint": "eslint .", "typecheck": "tsc --noEmit", "test": "vitest run" },
  "dependencies": { "better-auth": "^1.6.0", "@plataforma/crypto": "workspace:*", "@plataforma/db": "workspace:*" },
  "devDependencies": { "@plataforma/config": "workspace:*", "@better-auth/cli": "^1.6.0", "vitest": "^3.0.0", "eslint": "^9.0.0", "typescript": "^5.7.0" }
}
```
`packages/auth/tsconfig.json`:
```json
{ "extends": "@plataforma/config/tsconfig", "compilerOptions": { "rootDir": "src", "outDir": "dist" }, "include": ["src/**/*.ts"] }
```
`packages/auth/eslint.config.mjs`:
```javascript
import base from "@plataforma/config/eslint";
export default base;
```

- [ ] **Step 4: Generar el schema de Better Auth hacia `packages/db`**

> Verificar la última `1.6.x` con context7 antes (la API del CLI `generate` es estable en 1.6).

Run:
```bash
pnpm install
cd packages/auth && pnpm dlx @better-auth/cli@latest generate --config ./src/auth.ts --output ../db/src/schema/auth.ts -y
```
Expected: crea `packages/db/src/schema/auth.ts` con las tablas de Better Auth + organization (incluye `comuna`/`region`).

- [ ] **Step 5: Generar y aplicar la migración Drizzle del schema de auth**

Agregar a `packages/db/package.json` scripts:
```json
"db:generate": "drizzle-kit generate",
"db:migrate": "drizzle-kit migrate"
```
Crear `packages/db/drizzle.config.ts`:
```typescript
import { defineConfig } from "drizzle-kit";
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://alertas:alertas_dev@localhost:5432/alertas" },
});
```
Run:
```bash
cd packages/db && pnpm db:generate && pnpm db:migrate
docker exec alertas-postgres psql -U alertas -d alertas -tAc "SELECT to_regclass('public.organization') IS NOT NULL AND to_regclass('public.member') IS NOT NULL;"
```
Expected: imprime `t` (las tablas existen).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(auth): better-auth con drizzle + argon2id + organization (10 roles)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Tabla de dominio con `tenant_id` + rol `app_role` + RLS (migración cruda)

**Files:**
- Create: `packages/db/src/schema/departamento.ts`, `packages/db/drizzle/9001_rls_departamento.sql`
- Modify: `packages/db/src/schema/index.ts`

**Interfaces:**
- Produces: tabla `departamento(id, tenant_id, nombre, created_at)` con RLS FORCE y políticas por `app.tenant_id`; rol `app_role` (NOSUPERUSER, NOBYPASSRLS) con privilegios CRUD pero no DDL.

- [ ] **Step 1: Definir `departamento.ts` (Drizzle)**

```typescript
import { pgTable, uuid, text, timestamp, index } from "drizzle-orm/pg-core";

export const departamento = pgTable(
  "departamento",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    nombre: text("nombre").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_departamento_tenant").on(t.tenantId)],
);
```

- [ ] **Step 2: Exportar en `schema/index.ts`**

```typescript
export * from "./departamento.js";
```

- [ ] **Step 3: Generar la migración de la tabla**

Run: `cd packages/db && pnpm db:generate && pnpm db:migrate`
Expected: crea la tabla `departamento`.

- [ ] **Step 4: Crear migración cruda de RLS (`drizzle/9001_rls_departamento.sql`)**

```sql
-- Rol de aplicación SIN superusuario ni BYPASSRLS (clave para que RLS aísle de verdad)
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_role') THEN
    CREATE ROLE app_role NOSUPERUSER NOBYPASSRLS LOGIN PASSWORD 'app_dev';
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO app_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.departamento TO app_role;

ALTER TABLE public.departamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departamento FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS departamento_aislamiento ON public.departamento;
CREATE POLICY departamento_aislamiento ON public.departamento
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
```

- [ ] **Step 5: Aplicar la migración cruda**

Run: `docker exec -i alertas-postgres psql -U alertas -d alertas < packages/db/drizzle/9001_rls_departamento.sql`
Expected: `CREATE ROLE` / `GRANT` / `ALTER TABLE` / `CREATE POLICY` sin error.

- [ ] **Step 6: Verificar que la RLS está forzada**

Run: `docker exec alertas-postgres psql -U alertas -d alertas -tAc "SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE relname='departamento';"`
Expected: `t`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(db): tabla departamento con tenant_id, app_role y RLS forzada

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Helper de contexto de tenant `withTenant` (TDD)

**Files:**
- Create: `packages/db/src/tenant-context.ts`
- Modify: `packages/db/src/index.ts`
- Test: `packages/db/src/tenant-context.test.ts`

**Interfaces:**
- Consumes: `createDbClient`.
- Produces: `withTenant<T>(sql: Sql, tenantId: string, fn: (tx: Sql) => Promise<T>): Promise<T>` — abre transacción y ejecuta `SET LOCAL app.tenant_id` antes de `fn`.

- [ ] **Step 1: Escribir el test que falla (`tenant-context.test.ts`)**

```typescript
import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
import { withTenant } from "./tenant-context.js";

const appUrl = process.env.APP_DATABASE_URL ?? "postgres://app_role:app_dev@localhost:5432/alertas";
const sql = postgres(appUrl, { max: 5 });
afterAll(async () => { await sql.end(); });

describe("withTenant", () => {
  it("fija app.tenant_id dentro de la transacción", async () => {
    const value = await withTenant(sql, "tenant-xyz", async (tx) => {
      const r = await tx`SELECT current_setting('app.tenant_id', true) AS t`;
      return r[0]?.t;
    });
    expect(value).toBe("tenant-xyz");
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `cd packages/db && pnpm vitest run tenant-context`
Expected: FAIL — `withTenant` no existe.

- [ ] **Step 3: Implementar `tenant-context.ts`**

```typescript
import type { Sql } from "postgres";

export async function withTenant<T>(sql: Sql, tenantId: string, fn: (tx: Sql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    // set_config(..., true) = SET LOCAL: vive solo en esta transacción.
    await tx`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx as unknown as Sql);
  }) as Promise<T>;
}
```

- [ ] **Step 4: Exportar en `index.ts`**

```typescript
export { withTenant } from "./tenant-context.js";
```

- [ ] **Step 5: Ejecutar y verificar que pasa**

Run: `cd packages/db && pnpm vitest run tenant-context`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(db): withTenant (SET LOCAL app.tenant_id por transaccion) (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: 👑 Test de aislamiento multi-tenant por RLS (la joya — TDD)

**Files:**
- Test: `packages/db/src/rls-isolation.test.ts`

**Interfaces:**
- Consumes: `withTenant`, conexión como `app_role`.
- Produces: prueba ejecutable de que el tenant A no ve ni escribe filas del tenant B. **Criterio de aceptación central de SP-1.**

- [ ] **Step 1: Escribir el test (`rls-isolation.test.ts`)**

```typescript
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { withTenant } from "./tenant-context.js";

const appUrl = process.env.APP_DATABASE_URL ?? "postgres://app_role:app_dev@localhost:5432/alertas";
const sql = postgres(appUrl, { max: 5 });

const A = "tenant-a";
const B = "tenant-b";

beforeAll(async () => {
  await withTenant(sql, A, async (tx) => { await tx`INSERT INTO departamento (tenant_id, nombre) VALUES (${A}, 'DIDECO A')`; });
  await withTenant(sql, B, async (tx) => { await tx`INSERT INTO departamento (tenant_id, nombre) VALUES (${B}, 'DIDECO B')`; });
});
afterAll(async () => { await sql.end(); });

describe("aislamiento RLS multi-tenant", () => {
  it("el tenant A solo ve sus filas", async () => {
    const rows = await withTenant(sql, A, async (tx) => tx`SELECT nombre FROM departamento`);
    expect(rows.every((r) => r.nombre.endsWith("A"))).toBe(true);
    expect(rows.some((r) => r.nombre.endsWith("B"))).toBe(false);
  });

  it("el tenant A no puede insertar filas marcadas como del tenant B (WITH CHECK)", async () => {
    await expect(
      withTenant(sql, A, async (tx) => { await tx`INSERT INTO departamento (tenant_id, nombre) VALUES (${B}, 'intruso')`; }),
    ).rejects.toThrow();
  });

  it("sin contexto de tenant no se ve ninguna fila", async () => {
    const rows = await sql`SELECT * FROM departamento`;
    expect(rows.length).toBe(0);
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que PASA**

Run: `cd packages/db && pnpm vitest run rls-isolation`
Expected: PASS — los 3 casos. (Si el 3.º falla mostrando filas, el `app_role` tiene BYPASSRLS o es superusuario → revisar Task 4.)

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "test(db): aislamiento multi-tenant por RLS probado (joya de SP-1)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Bitácora de auditoría `append-only` con hash-chain (TDD)

**Files:**
- Create: `packages/db/src/schema/auditoria.ts`, `packages/db/drizzle/9002_auditoria_append_only.sql`, `apps/api/src/modules/auditoria/auditoria.service.ts`
- Test: `apps/api/src/modules/auditoria/auditoria.service.spec.ts`, y verificación SQL del append-only

**Interfaces:**
- Produces:
  - Tabla `bitacora_auditoria(id, tenant_id, actor_id, accion, recurso, datos, prev_hash, hash, created_at)`.
  - Regla de BD que **bloquea UPDATE y DELETE**.
  - `AuditoriaService.registrar(entrada): Promise<{ hash: string }>` que calcula `hash = sha256(prev_hash + payload)`.

- [ ] **Step 1: Definir `auditoria.ts` (Drizzle)**

```typescript
import { pgTable, uuid, text, jsonb, timestamp } from "drizzle-orm/pg-core";

export const bitacoraAuditoria = pgTable("bitacora_auditoria", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: text("tenant_id").notNull(),
  actorId: text("actor_id"),
  accion: text("accion").notNull(),
  recurso: text("recurso").notNull(),
  datos: jsonb("datos"),
  prevHash: text("prev_hash"),
  hash: text("hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
```

- [ ] **Step 2: Migración + regla append-only (`drizzle/9002_auditoria_append_only.sql`)**

```sql
GRANT SELECT, INSERT ON public.bitacora_auditoria TO app_role;
-- Nada de UPDATE/DELETE para la app:
REVOKE UPDATE, DELETE ON public.bitacora_auditoria FROM app_role;

ALTER TABLE public.bitacora_auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bitacora_auditoria FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS auditoria_aislamiento ON public.bitacora_auditoria;
CREATE POLICY auditoria_aislamiento ON public.bitacora_auditoria
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

-- Defensa extra a nivel de BD: rechazar mutaciones aunque alguien tuviera el grant.
CREATE OR REPLACE FUNCTION rechazar_mutacion_auditoria() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'bitacora_auditoria es append-only'; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_auditoria_append_only ON public.bitacora_auditoria;
CREATE TRIGGER trg_auditoria_append_only BEFORE UPDATE OR DELETE ON public.bitacora_auditoria
  FOR EACH ROW EXECUTE FUNCTION rechazar_mutacion_auditoria();
```

Aplicar:
```bash
cd packages/db && pnpm db:generate && pnpm db:migrate
docker exec -i alertas-postgres psql -U alertas -d alertas < drizzle/9002_auditoria_append_only.sql
```

- [ ] **Step 3: Verificar que UPDATE/DELETE fallan**

Run:
```bash
docker exec alertas-postgres psql -U alertas -d alertas -c "SET app.tenant_id='t'; INSERT INTO bitacora_auditoria (tenant_id,accion,recurso,hash) VALUES ('t','x','y','h');" \
&& docker exec alertas-postgres psql -U alertas -d alertas -c "DELETE FROM bitacora_auditoria;" 2>&1 | grep -q "append-only" && echo "BLOQUEADO OK"
```
Expected: imprime `BLOQUEADO OK`.

- [ ] **Step 4: Escribir el test del servicio (`auditoria.service.spec.ts`)**

```typescript
import { describe, it, expect } from "vitest";
import { AuditoriaService } from "./auditoria.service.js";

describe("AuditoriaService hash-chain", () => {
  it("encadena el hash con el anterior", () => {
    const svc = new AuditoriaService();
    const h1 = svc.calcularHash(null, { accion: "login", recurso: "sesion" });
    const h2 = svc.calcularHash(h1, { accion: "crear", recurso: "alerta" });
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h2).not.toBe(h1);
    // recomputar con el mismo prev da el mismo hash (determinista)
    expect(svc.calcularHash(h1, { accion: "crear", recurso: "alerta" })).toBe(h2);
  });
});
```

- [ ] **Step 5: Ejecutar y verificar que falla**

Run: `cd apps/api && pnpm vitest run auditoria`
Expected: FAIL — `AuditoriaService` no existe.

- [ ] **Step 6: Implementar `auditoria.service.ts`**

```typescript
import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";

export interface EntradaAuditoria { accion: string; recurso: string; datos?: unknown; }

@Injectable()
export class AuditoriaService {
  calcularHash(prevHash: string | null, entrada: EntradaAuditoria): string {
    const payload = JSON.stringify({ prevHash, accion: entrada.accion, recurso: entrada.recurso, datos: entrada.datos ?? null });
    return createHash("sha256").update(payload).digest("hex");
  }
}
```

- [ ] **Step 7: Ejecutar y verificar que pasa**

Run: `cd apps/api && pnpm vitest run auditoria`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(auditoria): bitacora append-only con hash-chain (TDD + regla de BD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 8: Montar Better Auth en NestJS (módulo `identidad`)

**Files:**
- Create: `apps/api/src/modules/identidad/identidad.controller.ts`, `apps/api/src/modules/identidad/identidad.module.ts`
- Modify: `apps/api/src/app.module.ts`, `apps/api/package.json` (dep `@plataforma/auth`)
- Test: `apps/api/test/identidad.e2e.spec.ts`

**Interfaces:**
- Consumes: `@plataforma/auth` (`auth`).
- Produces: rutas `POST /api/auth/sign-up/email`, `POST /api/auth/sign-in/email`, etc. servidas por el handler de Better Auth.

- [ ] **Step 1: Agregar dependencia y crear el controller que delega al handler**

`apps/api/src/modules/identidad/identidad.controller.ts`:
```typescript
import { All, Controller, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { toNodeHandler } from "better-auth/node";
import { auth } from "@plataforma/auth";

const handler = toNodeHandler(auth);

@Controller("api/auth")
export class IdentidadController {
  @All("*")
  async handle(@Req() req: Request, @Res() res: Response): Promise<void> {
    await handler(req, res);
  }
}
```

`apps/api/src/modules/identidad/identidad.module.ts`:
```typescript
import { Module } from "@nestjs/common";
import { IdentidadController } from "./identidad.controller.js";

@Module({ controllers: [IdentidadController] })
export class IdentidadModule {}
```

- [ ] **Step 2: Registrar en `app.module.ts` y desactivar el body-parser global para esa ruta**

`apps/api/src/app.module.ts`:
```typescript
import { Module } from "@nestjs/common";
import { SaludModule } from "./salud/salud.module.js";
import { IdentidadModule } from "./modules/identidad/identidad.module.js";

@Module({ imports: [SaludModule, IdentidadModule] })
export class AppModule {}
```

En `apps/api/src/main.ts`, deshabilitar el body parser de Nest (Better Auth parsea el cuerpo):
```typescript
const app = await NestFactory.create(AppModule, { bodyParser: false });
```

- [ ] **Step 3: Escribir el test e2e (`test/identidad.e2e.spec.ts`)**

```typescript
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module.js";

describe("identidad (e2e)", () => {
  let app: INestApplication;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication({ bodyParser: false });
    await app.init();
  });
  afterAll(async () => { await app.close(); });

  it("registra un usuario por email/password", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/auth/sign-up/email")
      .send({ email: `t${Date.now()}@iquique.cl`, password: "S3creto-Iquique!", name: "Test" });
    expect([200, 201]).toContain(res.status);
  });
});
```

(Agregar `supertest` y `@types/supertest` a devDependencies de `apps/api`.)

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `cd apps/api && pnpm install && pnpm vitest run identidad`
Expected: PASS (con Postgres + migraciones de auth aplicadas).

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(identidad): handler de better-auth montado en nestjs (e2e)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 9: Autorización RBAC deny-by-default + scaffolding ABAC (TDD)

**Files:**
- Create: `apps/api/src/modules/autorizacion/autorizacion.service.ts`
- Test: `apps/api/src/modules/autorizacion/autorizacion.service.spec.ts`

**Interfaces:**
- Consumes: `@plataforma/auth` (`roles`).
- Produces:
  - `AutorizacionService.puede(rol: RolNombre, permiso: { [recurso]: string[] }): boolean` — `deny-by-default`, usa el access-control de Better Auth.
  - `AutorizacionService.dentroDeAlcance(ctx, recurso): boolean` — chequeo ABAC (departamento) para `jefe_departamento`.

- [ ] **Step 1: Escribir el test que falla (`autorizacion.service.spec.ts`)**

```typescript
import { describe, it, expect } from "vitest";
import { AutorizacionService } from "./autorizacion.service.js";

const svc = new AutorizacionService();

describe("AutorizacionService (RBAC deny-by-default)", () => {
  it("digitador puede crear alerta", () => {
    expect(svc.puede("digitador", { alerta: ["crear"] })).toBe(true);
  });
  it("consulta NO puede crear alerta", () => {
    expect(svc.puede("consulta", { alerta: ["crear"] })).toBe(false);
  });
  it("rol desconocido es denegado por defecto", () => {
    // @ts-expect-error rol inexistente
    expect(svc.puede("fantasma", { alerta: ["leer"] })).toBe(false);
  });
});

describe("AutorizacionService (ABAC alcance)", () => {
  it("jefe_departamento solo dentro de su departamento", () => {
    const ctx = { rol: "jefe_departamento" as const, departamentoId: "d1" };
    expect(svc.dentroDeAlcance(ctx, { departamentoId: "d1" })).toBe(true);
    expect(svc.dentroDeAlcance(ctx, { departamentoId: "d2" })).toBe(false);
  });
  it("supervisor no está acotado por departamento", () => {
    const ctx = { rol: "supervisor" as const, departamentoId: "d1" };
    expect(svc.dentroDeAlcance(ctx, { departamentoId: "d2" })).toBe(true);
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `cd apps/api && pnpm vitest run autorizacion`
Expected: FAIL — `AutorizacionService` no existe.

- [ ] **Step 3: Implementar `autorizacion.service.ts`**

```typescript
import { Injectable } from "@nestjs/common";
import { roles } from "@plataforma/auth";

export type RolNombre = keyof typeof roles;
type Permiso = Record<string, string[]>;
interface AbacCtx { rol: RolNombre; departamentoId?: string; }

@Injectable()
export class AutorizacionService {
  puede(rol: RolNombre, permiso: Permiso): boolean {
    const r = roles[rol];
    if (!r) return false; // deny-by-default
    return r.authorize(permiso).success;
  }

  dentroDeAlcance(ctx: AbacCtx, recurso: { departamentoId?: string }): boolean {
    if (ctx.rol !== "jefe_departamento") return true; // sin acotar por departamento
    return Boolean(ctx.departamentoId) && ctx.departamentoId === recurso.departamentoId;
  }
}
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `cd apps/api && pnpm vitest run autorizacion`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(autorizacion): RBAC deny-by-default + scaffolding ABAC (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 10: Seed idempotente — tenant Iquique + admin_municipal (TDD)

**Files:**
- Create: `packages/db/src/seed.ts`
- Modify: `packages/db/package.json` (script `db:seed`)
- Test: `packages/db/src/seed.test.ts`

**Interfaces:**
- Consumes: `@plataforma/auth` (`auth`), `withTenant`.
- Produces: `seed(): Promise<{ tenantId: string; adminEmail: string }>` — crea (si no existen) la organización Iquique y un usuario `admin_municipal`. Idempotente.

- [ ] **Step 1: Escribir el test que falla (`seed.test.ts`)**

```typescript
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
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `cd packages/db && pnpm vitest run seed`
Expected: FAIL — `./seed` no existe.

- [ ] **Step 3: Implementar `seed.ts`**

```typescript
import { auth } from "@plataforma/auth";
import { createDbClient } from "./client.js";

const ADMIN_EMAIL = "admin@iquique.cl";
const ADMIN_PASS = process.env.SEED_ADMIN_PASSWORD ?? "Iquique-Admin-2026!";

export async function seed(): Promise<{ tenantId: string; adminEmail: string }> {
  const url = process.env.DATABASE_URL ?? "postgres://alertas:alertas_dev@localhost:5432/alertas";
  const { sql } = createDbClient(url);
  try {
    // Usuario admin (idempotente: si ya existe, sign-up falla y lo ignoramos)
    await auth.api.signUpEmail({ body: { email: ADMIN_EMAIL, password: ADMIN_PASS, name: "Admin Iquique" } }).catch(() => undefined);
    const userRows = await sql`SELECT id FROM "user" WHERE email = ${ADMIN_EMAIL} LIMIT 1`;
    const userId = userRows[0]?.id as string;

    // Organización Iquique (idempotente por slug)
    const existing = await sql`SELECT id FROM organization WHERE slug = 'iquique' LIMIT 1`;
    let tenantId = existing[0]?.id as string | undefined;
    if (!tenantId) {
      const created = await sql`
        INSERT INTO organization (id, name, slug, comuna, region, "createdAt")
        VALUES (gen_random_uuid()::text, 'Municipalidad de Iquique', 'iquique', 'Iquique', 'Tarapacá', now())
        RETURNING id`;
      tenantId = created[0]?.id as string;
    }

    // Membresía admin_municipal (idempotente)
    await sql`
      INSERT INTO member (id, "organizationId", "userId", role, "createdAt")
      SELECT gen_random_uuid()::text, ${tenantId}, ${userId}, 'admin_municipal', now()
      WHERE NOT EXISTS (SELECT 1 FROM member WHERE "organizationId" = ${tenantId} AND "userId" = ${userId})`;

    return { tenantId: tenantId!, adminEmail: ADMIN_EMAIL };
  } finally {
    await sql.end();
  }
}
```

> **Nota:** los nombres exactos de columnas (`"createdAt"`, `"organizationId"`, `"userId"`) deben coincidir con el schema generado por Better Auth en la Task 3; ajustar si el generador usó otra capitalización.

- [ ] **Step 4: Agregar script y ejecutar el test**

`packages/db/package.json` scripts: `"db:seed": "tsx src/seed.ts"` (agregar `tsx` a devDependencies).
Run: `cd packages/db && pnpm install && pnpm vitest run seed`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(db): seed idempotente de Iquique + admin_municipal (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 11: CI aplica migraciones y RLS antes de los tests (adaptación)

**Files:**
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: migraciones Drizzle de `packages/db` + SQL crudo `9001_rls_departamento.sql` / `9002_auditoria_append_only.sql`.
- Produces: CI donde los tests de RLS/tenant/seed/e2e corren contra una BD con schema, `app_role` y políticas aplicadas — pipeline verde en runner fresco.

- [ ] **Step 1: Agregar pasos al workflow después de habilitar extensiones**: (a) `pnpm --filter @plataforma/db db:migrate` con `DATABASE_URL` del servicio; (b) aplicar los SQL crudos `packages/db/drizzle/9001*.sql` y `9002*.sql` vía `psql`; (c) exportar `APP_DATABASE_URL=postgres://app_role:app_dev@localhost:5432/alertas` y `BETTER_AUTH_SECRET` (valor dummy de CI) en el `env` del job.
- [ ] **Step 2: Validar sintaxis YAML** (one-liner python3 de SP-0).
- [ ] **Step 3: Reproducir la secuencia localmente** contra el contenedor (mismo orden que CI) y correr `pnpm turbo lint typecheck build test` en verde.
- [ ] **Step 4: Commit** — `ci: migraciones y rls aplicadas antes de los tests` con el trailer estándar.

---

## Criterio de cierre de SP-1

- [ ] `pnpm turbo lint typecheck build test` en verde en todo el monorepo.
- [ ] **Aislamiento RLS probado** (Task 6): tenant A no lee ni inserta filas de B; sin contexto no se ve nada.
- [ ] Login/registro funcionan vía Better Auth (Task 8 e2e).
- [ ] Contraseñas con argon2id (parámetros ASVS); ninguna en texto/cifrado reversible.
- [ ] Bitácora append-only: UPDATE/DELETE rechazados por la BD; hash-chain válido.
- [ ] Autorización deny-by-default: rol sin permiso → denegado; ABAC acota a `jefe_departamento`.
- [ ] Seed idempotente crea Iquique + `admin_municipal`.
- [ ] `salud` vive en `src/modules/` sin fixtures sintéticos; boundaries gobiernan módulos reales (Task 0).
- [ ] CI aplica migraciones + RLS antes de los tests; workflow reproducible localmente (Task 11).

## Self-Review (cobertura del spec)

- Multi-tenancy + RLS (spec §4.3) → Tasks 4, 5, 6. ✅
- 10 roles + RBAC + ABAC (spec §4.1, §4.2) → Tasks 3, 9. ✅
- argon2id (spec §5.3) → Task 1. ✅
- Envelope encryption + blind index (spec §5.2, §5.3) → Task 2 (scaffolding; el cifrado de campos reales de `persona_involucrada` llega en SP-2). ✅
- Bitácora hash-chain append-only (spec §5.1, §5.3) → Task 7. ✅
- Auth (Better Auth) (spec §3.2) → Tasks 3, 8. ✅
- Seed Iquique (spec §10) → Task 10. ✅
- **Type consistency:** `withTenant(sql, tenantId, fn)` con firma idéntica en Tasks 5, 6, 10; `roles` importado de `@plataforma/auth` usado en Tasks 3 y 9; `createDbClient` (de SP-0) reutilizado. ✅
- **Pendiente para SP-2** (correcto, fuera de alcance): aplicar cifrado de campo a columnas reales de personas; `departamento` aquí es tabla-prueba de RLS, su modelo definitivo y catálogos van en SP-2.
