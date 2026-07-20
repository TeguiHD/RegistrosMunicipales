# SP-CV Fase 1 — Cimientos de Datos, Validación Chilena y Contratos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir la capa de datos del dominio Custodia Vehicular (esquema Drizzle + RLS forzada + append-only), la validación chilena (RUT con dígito verificador, patente) y los contratos Zod compartidos web↔api — todo verificable de forma aislada, sin API ni UI todavía.

**Architecture:** Extiende la plataforma existente (SP-1). Reutiliza el patrón de `packages/db` (tablas Drizzle + SQL crudo de RLS aplicado por psql como owner) y `packages/crypto` (cifrado de campo + blind index). Llena `packages/contracts` (hoy stub) con validadores puros y DTOs Zod. Los estados son un enum canónico del dominio; los vocabularios sucios de la BBDD histórica se absorben en catálogos por tenant.

**Tech Stack:** TypeScript 5.7 (ESM `NodeNext`), Drizzle ORM 1.0.0-rc.4, PostgreSQL 18 + PostGIS 3.6, `postgres` (postgres.js) 3.4, Zod 4, Vitest 3, pnpm + Turborepo.

## Global Constraints

- **Cero confianza en params del cliente para el tenant:** todo acceso a datos de dominio va por `withTenant(sql, tenantId, fn)` (rol `app_role`, `NOSUPERUSER NOBYPASSRLS`). Copiado del patrón de SP-1.
- **RLS forzada en TODA tabla con `tenant_id`:** `ENABLE` + `FORCE ROW LEVEL SECURITY`, política `USING`+`WITH CHECK (tenant_id = current_setting('app.tenant_id', true))`, y `CHECK (tenant_id <> '')`. Patrón de `9001_rls_departamento.sql`.
- **SQL crudo (roles/RLS/triggers) va en archivos `90NN_*.sql` fuera del journal de Drizzle**, idempotentes (`IF NOT EXISTS` / `CREATE OR REPLACE`), aplicados por psql como owner DESPUÉS de `db:migrate`. NUNCA los aplica `db:migrate`.
- **Drizzle:** toda tabla nueva se agrega al array explícito `schema:` de `packages/db/drizzle.config.ts` Y se re-exporta desde `packages/db/src/schema/index.ts`. Imports intra-paquete con extensión `.js` (ESM NodeNext).
- **PII cifrada:** `patente`, `n_motor`, `n_chasis`, `rut`, `nombre` se guardan como columnas `*_cifrado` (payload de `encryptField`) + columnas `*_bidx` (HMAC de `blindIndex`) para búsqueda exacta. Nunca en claro. (El cifrado real lo ejecuta la capa API en la Fase 2; esta fase solo define las columnas.)
- **Versión de dependencias fijada:** Drizzle `1.0.0-rc.4` exacto (override global del monorepo). Zod `^4.0.0`.
- **Commits:** estilo conventional (`feat(...)`, `test(...)`, `docs(...)`) con scope del dominio; terminar el mensaje con el trailer `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.
- **Rama de trabajo:** `sp-cv-custodia-vehicular` (ya creada; contiene el spec).

**Estados canónicos del dominio** (enum, NO catálogo): `ingresado`, `apto_remate`, `entregado`, `rematado`, `dev_placa`, `subasta`.

**`traslado_por`** (enum de valores fijos): `municipio`, `grua`, `carabineros`, `licitacion`, `investigaciones`.

---

## File Structure

**`packages/contracts/`** (hoy stub `export {}`):
- `src/chile/rut.ts` — validación + canonicalización de RUT (lógica pura + `rutSchema` Zod).
- `src/chile/patente.ts` — validación + normalización de patente chilena (lógica pura + `patenteSchema` Zod).
- `src/custodia/estado.ts` — enum de estados + máquina de transiciones válidas (data, sin efectos).
- `src/custodia/dtos.ts` — `crearCustodiaSchema` / `actualizarCustodiaSchema` Zod.
- `src/index.ts` — barrel público.
- `package.json` — añadir `zod`, `vitest` y script `test`.
- Tests junto a cada archivo (`*.test.ts`).

**`packages/db/`** (extiende el esquema existente):
- `src/schema/custodia-catalogos.ts` — 8 catálogos por tenant.
- `src/schema/custodia.ts` — `custodia` + `custodia_estado_historial`.
- `src/schema/custodia-satelites.ts` — `propietario`, `pago_arancel`, `entrega`, `adjunto`.
- `src/schema/remate.ts` — `remate`, `remate_item`.
- `src/schema/index.ts` — re-exportar los 4 archivos nuevos (modificar).
- `drizzle.config.ts` — añadir los 4 archivos al array `schema:` (modificar).
- `drizzle/9003_rls_catalogos.sql`, `drizzle/9004_rls_custodia.sql`, `drizzle/9005_historial_append_only.sql`, `drizzle/9006_rls_satelites.sql`, `drizzle/9007_rls_remate.sql` — RLS/append-only.
- `src/custodia-rls.test.ts`, `src/custodia-append-only.test.ts` — aislamiento y append-only.
- `drizzle/README.md` — documentar 9003–9007 (modificar).

---

## Task 1: Validación y canonicalización de RUT (contracts)

**Files:**
- Modify: `packages/contracts/package.json`
- Create: `packages/contracts/src/chile/rut.ts`
- Test: `packages/contracts/src/chile/rut.test.ts`

**Interfaces:**
- Produces:
  - `esRutValido(rut: string): boolean` — valida el dígito verificador (módulo 11).
  - `canonicalizarRut(rut: string): string` — forma canónica `"NNNNNNNN-D"` (sin puntos, K mayúscula) para blind index. Lanza si el formato es irrecuperable.
  - `rutSchema: z.ZodType<string>` — Zod que acepta un RUT válido y lo transforma a su forma canónica.

- [ ] **Step 1: Añadir dependencias y script de test a contracts**

Editar `packages/contracts/package.json` — añadir el script `test` y las deps:

```json
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "lint": "eslint .",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "zod": "^4.0.0"
  },
  "devDependencies": {
    "@plataforma/config": "workspace:*",
    "vitest": "^3.0.0",
    "eslint": "^9.0.0",
    "typescript": "^5.7.0"
  }
```

Luego instalar:

Run: `pnpm install`
Expected: instala `zod` y `vitest` en `@plataforma/contracts` sin errores.

- [ ] **Step 2: Escribir el test que falla**

Crear `packages/contracts/src/chile/rut.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { esRutValido, canonicalizarRut, rutSchema } from "./rut.js";

describe("esRutValido", () => {
  it("acepta RUT válido con DV numérico", () => {
    expect(esRutValido("18.992.351-2")).toBe(true);
  });
  it("acepta RUT válido con DV K", () => {
    expect(esRutValido("15.632.482-K")).toBe(true);
  });
  it("acepta RUT sin puntos ni formato", () => {
    expect(esRutValido("189923512")).toBe(true);
  });
  it("rechaza DV incorrecto", () => {
    expect(esRutValido("18.992.351-3")).toBe(false);
  });
  it("rechaza basura", () => {
    expect(esRutValido("no-es-rut")).toBe(false);
  });
});

describe("canonicalizarRut", () => {
  it("normaliza variantes de formato a la misma forma canónica", () => {
    expect(canonicalizarRut("15.632.482-K")).toBe("15632482-K");
    expect(canonicalizarRut("15632482k")).toBe("15632482-K");
  });
  it("lanza ante un RUT irrecuperable", () => {
    expect(() => canonicalizarRut("xx")).toThrow();
  });
});

describe("rutSchema", () => {
  it("transforma un RUT válido a su forma canónica", () => {
    expect(rutSchema.parse("15.632.482-k")).toBe("15632482-K");
  });
  it("falla ante un RUT inválido", () => {
    expect(rutSchema.safeParse("18.992.351-3").success).toBe(false);
  });
});
```

- [ ] **Step 3: Correr el test para verlo fallar**

Run: `pnpm --filter @plataforma/contracts exec vitest run src/chile/rut.test.ts`
Expected: FAIL — `Cannot find module './rut.js'`.

- [ ] **Step 4: Implementar `rut.ts`**

Crear `packages/contracts/src/chile/rut.ts`:

```typescript
import { z } from "zod";

/** Extrae cuerpo (dígitos) y DV (0-9/K) de cualquier variante de formato. */
function partir(rut: string): { cuerpo: string; dv: string } | null {
  const limpio = rut.replace(/[.\s-]/g, "").toUpperCase();
  if (limpio.length < 2) return null;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo)) return null;
  if (!/^[0-9K]$/.test(dv)) return null;
  return { cuerpo, dv };
}

/** Dígito verificador por módulo 11 (serie de multiplicadores 2..7). */
function calcularDv(cuerpo: string): string {
  let suma = 0;
  let mult = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return "0";
  if (resto === 10) return "K";
  return String(resto);
}

export function esRutValido(rut: string): boolean {
  const partes = partir(rut);
  if (partes === null) return false;
  return calcularDv(partes.cuerpo) === partes.dv;
}

export function canonicalizarRut(rut: string): string {
  const partes = partir(rut);
  if (partes === null) throw new Error(`RUT irrecuperable: ${rut}`);
  return `${partes.cuerpo}-${partes.dv}`;
}

export const rutSchema = z
  .string()
  .refine(esRutValido, { message: "RUT inválido (dígito verificador)" })
  .transform(canonicalizarRut);
```

- [ ] **Step 5: Correr el test para verlo pasar**

Run: `pnpm --filter @plataforma/contracts exec vitest run src/chile/rut.test.ts`
Expected: PASS (11 asserts en 3 bloques).

- [ ] **Step 6: Commit**

```bash
git add packages/contracts/package.json packages/contracts/src/chile/rut.ts packages/contracts/src/chile/rut.test.ts pnpm-lock.yaml
git commit -m "$(cat <<'EOF'
feat(contracts): validacion y canonicalizacion de RUT chileno (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 2: Validación y normalización de patente chilena (contracts)

**Files:**
- Create: `packages/contracts/src/chile/patente.ts`
- Test: `packages/contracts/src/chile/patente.test.ts`

**Interfaces:**
- Produces:
  - `normalizarPatente(patente: string): string` — mayúsculas, solo `[A-Z0-9]`.
  - `esPatenteValida(patente: string): boolean` — acepta formatos chilenos de auto y moto.
  - `patenteSchema: z.ZodType<string>` — Zod que normaliza y valida.

- [ ] **Step 1: Escribir el test que falla**

Crear `packages/contracts/src/chile/patente.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { normalizarPatente, esPatenteValida, patenteSchema } from "./patente.js";

describe("normalizarPatente", () => {
  it("quita separadores y pasa a mayúsculas", () => {
    expect(normalizarPatente("bf-dr 12")).toBe("BFDR12");
  });
});

describe("esPatenteValida", () => {
  it("acepta auto nuevo (4 letras + 2 dígitos)", () => {
    expect(esPatenteValida("BFDR12")).toBe(true);
  });
  it("acepta auto antiguo (2 letras + 4 dígitos)", () => {
    expect(esPatenteValida("AB1234")).toBe(true);
  });
  it("acepta moto (2 letras + 3 dígitos)", () => {
    expect(esPatenteValida("AB123")).toBe(true);
  });
  it("rechaza formato inválido", () => {
    expect(esPatenteValida("12ABCD")).toBe(false);
  });
  it("rechaza cadena vacía", () => {
    expect(esPatenteValida("")).toBe(false);
  });
});

describe("patenteSchema", () => {
  it("normaliza y acepta", () => {
    expect(patenteSchema.parse("bf-dr-12")).toBe("BFDR12");
  });
  it("rechaza inválida", () => {
    expect(patenteSchema.safeParse("XX").success).toBe(false);
  });
});
```

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `pnpm --filter @plataforma/contracts exec vitest run src/chile/patente.test.ts`
Expected: FAIL — `Cannot find module './patente.js'`.

- [ ] **Step 3: Implementar `patente.ts`**

Crear `packages/contracts/src/chile/patente.ts`:

```typescript
import { z } from "zod";

// Formatos vigentes en Chile (tras normalizar a [A-Z0-9]):
//   Auto nuevo:    4 letras + 2 dígitos   (BFDR12)
//   Auto antiguo:  2 letras + 4 dígitos   (AB1234)
//   Moto nueva:    3 letras + 2 dígitos   (ABC12)
//   Moto antigua:  2 letras + 3 dígitos   (AB123)
const FORMATOS = [/^[A-Z]{4}\d{2}$/, /^[A-Z]{2}\d{4}$/, /^[A-Z]{3}\d{2}$/, /^[A-Z]{2}\d{3}$/];

export function normalizarPatente(patente: string): string {
  return patente.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function esPatenteValida(patente: string): boolean {
  const n = normalizarPatente(patente);
  return FORMATOS.some((re) => re.test(n));
}

export const patenteSchema = z
  .string()
  .transform(normalizarPatente)
  .refine(esPatenteValida, { message: "Patente chilena inválida" });
```

- [ ] **Step 4: Correr el test para verlo pasar**

Run: `pnpm --filter @plataforma/contracts exec vitest run src/chile/patente.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/chile/patente.ts packages/contracts/src/chile/patente.test.ts
git commit -m "$(cat <<'EOF'
feat(contracts): validacion y normalizacion de patente chilena (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 3: Enum de estados, máquina de transiciones y DTOs de custodia (contracts)

**Files:**
- Create: `packages/contracts/src/custodia/estado.ts`
- Create: `packages/contracts/src/custodia/dtos.ts`
- Modify: `packages/contracts/src/index.ts`
- Test: `packages/contracts/src/custodia/estado.test.ts`
- Test: `packages/contracts/src/custodia/dtos.test.ts`

**Interfaces:**
- Consumes: `rutSchema`, `patenteSchema` (Tasks 1–2).
- Produces:
  - `ESTADOS_CUSTODIA: readonly ["ingresado","apto_remate","entregado","rematado","dev_placa","subasta"]`
  - `type EstadoCustodia = (typeof ESTADOS_CUSTODIA)[number]`
  - `TRANSICIONES: Record<EstadoCustodia, readonly EstadoCustodia[]>`
  - `esTransicionValida(desde: EstadoCustodia, hacia: EstadoCustodia): boolean`
  - `TRASLADO_POR: readonly ["municipio","grua","carabineros","licitacion","investigaciones"]`
  - `crearCustodiaSchema` / `actualizarCustodiaSchema` (Zod) y sus tipos inferidos `CrearCustodia` / `ActualizarCustodia`.

- [ ] **Step 1: Escribir el test de la máquina de estados (falla)**

Crear `packages/contracts/src/custodia/estado.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { ESTADOS_CUSTODIA, esTransicionValida } from "./estado.js";

describe("estados de custodia", () => {
  it("expone los 6 estados canónicos", () => {
    expect(ESTADOS_CUSTODIA).toHaveLength(6);
    expect(ESTADOS_CUSTODIA).toContain("apto_remate");
  });
});

describe("esTransicionValida", () => {
  it("permite ingresado → apto_remate", () => {
    expect(esTransicionValida("ingresado", "apto_remate")).toBe(true);
  });
  it("permite apto_remate → subasta", () => {
    expect(esTransicionValida("apto_remate", "subasta")).toBe(true);
  });
  it("rechaza salir de un estado terminal (entregado → ingresado)", () => {
    expect(esTransicionValida("entregado", "ingresado")).toBe(false);
  });
  it("rechaza un salto ilegal (ingresado → rematado)", () => {
    expect(esTransicionValida("ingresado", "rematado")).toBe(false);
  });
});
```

- [ ] **Step 2: Correr para verlo fallar**

Run: `pnpm --filter @plataforma/contracts exec vitest run src/custodia/estado.test.ts`
Expected: FAIL — `Cannot find module './estado.js'`.

- [ ] **Step 3: Implementar `estado.ts`**

Crear `packages/contracts/src/custodia/estado.ts`:

```typescript
export const ESTADOS_CUSTODIA = [
  "ingresado",
  "apto_remate",
  "entregado",
  "rematado",
  "dev_placa",
  "subasta",
] as const;

export type EstadoCustodia = (typeof ESTADOS_CUSTODIA)[number];

export const TRASLADO_POR = [
  "municipio",
  "grua",
  "carabineros",
  "licitacion",
  "investigaciones",
] as const;

export type TrasladoPor = (typeof TRASLADO_POR)[number];

/** Transiciones válidas. Los estados ausentes como clave-origen son terminales. */
export const TRANSICIONES: Record<EstadoCustodia, readonly EstadoCustodia[]> = {
  ingresado: ["apto_remate", "entregado", "dev_placa"],
  apto_remate: ["subasta", "entregado", "dev_placa"],
  subasta: ["rematado", "entregado"],
  entregado: [],
  rematado: [],
  dev_placa: [],
};

export function esTransicionValida(desde: EstadoCustodia, hacia: EstadoCustodia): boolean {
  return TRANSICIONES[desde].includes(hacia);
}
```

- [ ] **Step 4: Correr para verlo pasar**

Run: `pnpm --filter @plataforma/contracts exec vitest run src/custodia/estado.test.ts`
Expected: PASS.

- [ ] **Step 5: Escribir el test de los DTOs (falla)**

Crear `packages/contracts/src/custodia/dtos.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { crearCustodiaSchema } from "./dtos.js";

const base = {
  nIngreso: 12571,
  fechaIngreso: "2026-07-18T14:00:00.000Z",
  patente: "bf-dr-12",
  conLlave: true,
  trasladoPor: "municipio",
};

describe("crearCustodiaSchema", () => {
  it("acepta un ingreso mínimo válido y normaliza la patente", () => {
    const r = crearCustodiaSchema.parse(base);
    expect(r.patente).toBe("BFDR12");
    expect(r.estadoActual).toBe("ingresado"); // default
  });
  it("acepta patente ausente (SIN PPU)", () => {
    const { patente, ...sinPatente } = base;
    expect(crearCustodiaSchema.safeParse(sinPatente).success).toBe(true);
  });
  it("rechaza patente inválida", () => {
    expect(crearCustodiaSchema.safeParse({ ...base, patente: "12ABCD" }).success).toBe(false);
  });
  it("rechaza trasladoPor fuera del enum", () => {
    expect(crearCustodiaSchema.safeParse({ ...base, trasladoPor: "helicoptero" }).success).toBe(false);
  });
  it("rechaza nIngreso no entero", () => {
    expect(crearCustodiaSchema.safeParse({ ...base, nIngreso: 1.5 }).success).toBe(false);
  });
});
```

- [ ] **Step 6: Correr para verlo fallar**

Run: `pnpm --filter @plataforma/contracts exec vitest run src/custodia/dtos.test.ts`
Expected: FAIL — `Cannot find module './dtos.js'`.

- [ ] **Step 7: Implementar `dtos.ts`**

Crear `packages/contracts/src/custodia/dtos.ts`:

```typescript
import { z } from "zod";
import { patenteSchema } from "../chile/patente.js";
import { ESTADOS_CUSTODIA, TRASLADO_POR } from "./estado.js";

const uuid = z.string().uuid();

export const crearCustodiaSchema = z.object({
  nIngreso: z.number().int().nonnegative(),
  fechaIngreso: z.string().datetime(),
  patente: patenteSchema.optional(),
  tipoId: uuid.optional(),
  marcaId: uuid.optional(),
  modeloId: uuid.optional(),
  colorId: uuid.optional(),
  anio: z.number().int().min(1900).max(2100).optional(),
  conLlave: z.boolean().optional(),
  nMotor: z.string().min(1).optional(),
  nChasis: z.string().min(1).optional(),
  entidadOrigenId: uuid.optional(),
  gruaId: uuid.optional(),
  trasladoPor: z.enum(TRASLADO_POR).optional(),
  juzgadoFiscaliaId: uuid.optional(),
  actaNumero: z.string().max(60).optional(),
  parteCitacion: z.string().max(120).optional(),
  motivoId: uuid.optional(),
  ubicacionPatio: z.string().max(60).optional(),
  observaciones: z.string().max(2000).optional(),
  alertaId: uuid.optional(),
  estadoActual: z.enum(ESTADOS_CUSTODIA).default("ingresado"),
});

export type CrearCustodia = z.infer<typeof crearCustodiaSchema>;

// Actualización: todo opcional salvo el control de concurrencia optimista.
export const actualizarCustodiaSchema = crearCustodiaSchema
  .partial()
  .extend({ version: z.number().int().nonnegative() });

export type ActualizarCustodia = z.infer<typeof actualizarCustodiaSchema>;
```

- [ ] **Step 8: Correr para verlo pasar**

Run: `pnpm --filter @plataforma/contracts exec vitest run src/custodia/dtos.test.ts`
Expected: PASS.

- [ ] **Step 9: Exportar todo desde el barrel público**

Reemplazar `packages/contracts/src/index.ts`:

```typescript
export * from "./chile/rut.js";
export * from "./chile/patente.js";
export * from "./custodia/estado.js";
export * from "./custodia/dtos.js";
```

- [ ] **Step 10: Verificar build/typecheck del paquete**

Run: `pnpm --filter @plataforma/contracts run typecheck && pnpm --filter @plataforma/contracts test`
Expected: typecheck sin errores; todos los tests del paquete en verde.

- [ ] **Step 11: Commit**

```bash
git add packages/contracts/src/custodia packages/contracts/src/index.ts
git commit -m "$(cat <<'EOF'
feat(contracts): estados, transiciones y DTOs Zod de custodia (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 4: Esquema de catálogos + RLS + test de aislamiento

**Files:**
- Create: `packages/db/src/schema/custodia-catalogos.ts`
- Modify: `packages/db/src/schema/index.ts`
- Modify: `packages/db/drizzle.config.ts`
- Create: `packages/db/drizzle/9003_rls_catalogos.sql`
- Test: `packages/db/src/custodia-rls.test.ts`

**Interfaces:**
- Produces (tablas Drizzle): `tipoVehiculo`, `marca`, `modelo`, `color`, `grua`, `entidadOrigen`, `juzgadoFiscalia`, `motivoRetencion`. Cada una: `id` uuid PK, `tenantId` text, `nombre` text, `createdAt` timestamptz; `modelo` añade `marcaId` uuid. Nombres de tabla en snake_case: `tipo_vehiculo`, `marca`, `modelo`, `color`, `grua`, `entidad_origen`, `juzgado_fiscalia`, `motivo_retencion`.

- [ ] **Step 1: Definir el esquema de catálogos**

Crear `packages/db/src/schema/custodia-catalogos.ts`:

```typescript
import { pgTable, uuid, text, timestamp, index } from "drizzle-orm/pg-core";

/** Fábrica para los catálogos homogéneos (id/tenant/nombre). */
function catalogoSimple(tabla: string) {
  return pgTable(
    tabla,
    {
      id: uuid("id").primaryKey().defaultRandom(),
      tenantId: text("tenant_id").notNull(),
      nombre: text("nombre").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (t) => [index(`idx_${tabla}_tenant`).on(t.tenantId)],
  );
}

export const tipoVehiculo = catalogoSimple("tipo_vehiculo");
export const marca = catalogoSimple("marca");
export const color = catalogoSimple("color");
export const grua = catalogoSimple("grua");
export const entidadOrigen = catalogoSimple("entidad_origen");
export const juzgadoFiscalia = catalogoSimple("juzgado_fiscalia");
export const motivoRetencion = catalogoSimple("motivo_retencion");

// `modelo` cuelga de `marca` (mismo tenant; RLS + app-layer garantizan el aislamiento).
export const modelo = pgTable(
  "modelo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    marcaId: uuid("marca_id").notNull(),
    nombre: text("nombre").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_modelo_tenant").on(t.tenantId), index("idx_modelo_marca").on(t.marcaId)],
);
```

- [ ] **Step 2: Registrar en el barrel y en drizzle.config**

En `packages/db/src/schema/index.ts` añadir al final:

```typescript
export * from "./custodia-catalogos.js";
```

En `packages/db/drizzle.config.ts`, extender el array `schema:`:

```typescript
  schema: [
    "./src/schema/auth.ts",
    "./src/schema/departamento.ts",
    "./src/schema/auditoria.ts",
    "./src/schema/custodia-catalogos.ts",
  ],
```

- [ ] **Step 3: Generar la migración de Drizzle**

Run: `pnpm --filter @plataforma/db run db:generate`
Expected: crea una nueva carpeta `drizzle/2026...._*/` con `CREATE TABLE tipo_vehiculo`, `marca`, `modelo`, etc. Revisar el `migration.sql` generado: debe contener las 8 tablas y ningún DROP.

- [ ] **Step 4: Escribir el SQL de RLS para catálogos**

Crear `packages/db/drizzle/9003_rls_catalogos.sql`:

```sql
-- RLS forzada + política de aislamiento para los catálogos de custodia.
-- Idempotente; se aplica como owner DESPUÉS de db:migrate (patrón 9001/9002).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tipo_vehiculo','marca','modelo','color','grua',
    'entidad_origen','juzgado_fiscalia','motivo_retencion'
  ] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO app_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_aislamiento', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I USING (tenant_id = current_setting(''app.tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true))',
      t || '_aislamiento', t
    );
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = t || '_tenant_no_vacio') THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (tenant_id <> '''')', t, t || '_tenant_no_vacio');
    END IF;
  END LOOP;
END $$;
```

- [ ] **Step 5: Aplicar migración + RLS a la BD de desarrollo**

Run:
```bash
pnpm --filter @plataforma/db run db:migrate
psql "${DATABASE_URL:-postgres://alertas:alertas_dev@localhost:5432/alertas}" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9003_rls_catalogos.sql
```
Expected: migración aplicada; el script 9003 corre sin error (`DO` block sin salida).

- [ ] **Step 6: Escribir el test de aislamiento (falla si el SQL no está aplicado)**

Crear `packages/db/src/custodia-rls.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { withTenant } from "./tenant-context.js";

const appUrl = process.env.APP_DATABASE_URL ?? "postgres://app_role:app_dev@localhost:5432/alertas";
const sql = postgres(appUrl, { max: 5 });

const A = "tenant-cv-a";
const B = "tenant-cv-b";

beforeAll(async () => {
  await withTenant(sql, A, async (tx) => { await tx`INSERT INTO marca (tenant_id, nombre) VALUES (${A}, 'TOYOTA-A')`; });
  await withTenant(sql, B, async (tx) => { await tx`INSERT INTO marca (tenant_id, nombre) VALUES (${B}, 'TOYOTA-B')`; });
});
afterAll(async () => {
  await withTenant(sql, A, async (tx) => { await tx`DELETE FROM marca WHERE nombre = 'TOYOTA-A'`; });
  await withTenant(sql, B, async (tx) => { await tx`DELETE FROM marca WHERE nombre = 'TOYOTA-B'`; });
  await sql.end();
});

describe("aislamiento RLS de catálogos de custodia", () => {
  it("el tenant A solo ve su marca", async () => {
    const rows = await withTenant(sql, A, async (tx) => tx`SELECT nombre FROM marca`);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows.every((r) => r.nombre.endsWith("A"))).toBe(true);
    expect(rows.some((r) => r.nombre.endsWith("B"))).toBe(false);
  });

  it("A no puede insertar una marca marcada como del tenant B (WITH CHECK)", async () => {
    await expect(
      withTenant(sql, A, async (tx) => { await tx`INSERT INTO marca (tenant_id, nombre) VALUES (${B}, 'intruso')`; }),
    ).rejects.toThrow(/row-level security/);
  });

  it("sin contexto de tenant no se ve ninguna marca", async () => {
    const rows = await sql`SELECT * FROM marca`;
    expect(rows.length).toBe(0);
  });
});
```

- [ ] **Step 7: Correr el test de aislamiento**

Run: `pnpm --filter @plataforma/db exec vitest run src/custodia-rls.test.ts`
Expected: PASS (3 asserts). Si falla el 3º con filas visibles, la RLS no se aplicó → re-correr Step 5.

- [ ] **Step 8: Commit**

```bash
git add packages/db/src/schema/custodia-catalogos.ts packages/db/src/schema/index.ts packages/db/drizzle.config.ts packages/db/drizzle/ packages/db/src/custodia-rls.test.ts
git commit -m "$(cat <<'EOF'
feat(db): catalogos de custodia con RLS forzada por tenant (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 5: Esquema de `custodia` + historial append-only + RLS

**Files:**
- Create: `packages/db/src/schema/custodia.ts`
- Modify: `packages/db/src/schema/index.ts`
- Modify: `packages/db/drizzle.config.ts`
- Create: `packages/db/drizzle/9004_rls_custodia.sql`
- Create: `packages/db/drizzle/9005_historial_append_only.sql`
- Test: `packages/db/src/custodia-append-only.test.ts`
- Modify: `packages/db/src/custodia-rls.test.ts` (añadir cobertura de `custodia`)

**Interfaces:**
- Consumes: patrón de RLS (Task 4).
- Produces:
  - `custodia` — tabla espina. Columnas snake_case: `id`, `tenant_id`, `n_ingreso` (int), `fecha_ingreso` (timestamptz), `patente_cifrada`, `patente_bidx`, `tipo_id`, `marca_id`, `modelo_id`, `color_id`, `anio`, `con_llave` (bool), `n_motor_cifrado`, `n_chasis_cifrado`, `entidad_origen_id`, `grua_id`, `traslado_por`, `juzgado_fiscalia_id`, `acta_numero`, `parte_citacion`, `motivo_id`, `ubicacion_patio`, `estado_actual` (default `'ingresado'`), `observaciones_cifradas`, `fecha_entrega`, `alerta_id`, `version` (int default 0), `idempotency_key`, `created_at`, `updated_at`. Unique `(tenant_id, n_ingreso)`; index `(tenant_id, patente_bidx)` y `(tenant_id, estado_actual, fecha_ingreso)`.
  - `custodiaEstadoHistorial` — `id`, `tenant_id`, `custodia_id`, `estado`, `motivo`, `actor_id`, `created_at`. Append-only.

- [ ] **Step 1: Definir el esquema**

Crear `packages/db/src/schema/custodia.ts`:

```typescript
import { pgTable, uuid, text, integer, boolean, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";

export const custodia = pgTable(
  "custodia",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    nIngreso: integer("n_ingreso").notNull(),
    fechaIngreso: timestamp("fecha_ingreso", { withTimezone: true }).notNull(),
    // PII cifrada (payload de encryptField) + blind index (HMAC) para búsqueda exacta.
    patenteCifrada: text("patente_cifrada"),
    patenteBidx: text("patente_bidx"),
    tipoId: uuid("tipo_id"),
    marcaId: uuid("marca_id"),
    modeloId: uuid("modelo_id"),
    colorId: uuid("color_id"),
    anio: integer("anio"),
    conLlave: boolean("con_llave"),
    nMotorCifrado: text("n_motor_cifrado"),
    nChasisCifrado: text("n_chasis_cifrado"),
    entidadOrigenId: uuid("entidad_origen_id"),
    gruaId: uuid("grua_id"),
    trasladoPor: text("traslado_por"),
    juzgadoFiscaliaId: uuid("juzgado_fiscalia_id"),
    actaNumero: text("acta_numero"),
    parteCitacion: text("parte_citacion"),
    motivoId: uuid("motivo_id"),
    ubicacionPatio: text("ubicacion_patio"),
    estadoActual: text("estado_actual").notNull().default("ingresado"),
    observacionesCifradas: text("observaciones_cifradas"),
    fechaEntrega: timestamp("fecha_entrega", { withTimezone: true }),
    alertaId: uuid("alerta_id"),
    version: integer("version").notNull().default(0),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("uq_custodia_tenant_ningreso").on(t.tenantId, t.nIngreso),
    index("idx_custodia_patente_bidx").on(t.tenantId, t.patenteBidx),
    index("idx_custodia_estado").on(t.tenantId, t.estadoActual, t.fechaIngreso),
  ],
);

export const custodiaEstadoHistorial = pgTable(
  "custodia_estado_historial",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    estado: text("estado").notNull(),
    motivo: text("motivo"),
    actorId: text("actor_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_historial_custodia").on(t.tenantId, t.custodiaId)],
);
```

- [ ] **Step 2: Registrar en barrel y drizzle.config**

En `packages/db/src/schema/index.ts` añadir:

```typescript
export * from "./custodia.js";
```

En `packages/db/drizzle.config.ts`, añadir `"./src/schema/custodia.ts"` al array `schema:`.

- [ ] **Step 3: Generar la migración**

Run: `pnpm --filter @plataforma/db run db:generate`
Expected: nueva carpeta de migración con `CREATE TABLE custodia` y `custodia_estado_historial`, los índices y el unique. Sin DROP de tablas existentes.

- [ ] **Step 4: SQL de RLS de `custodia`**

Crear `packages/db/drizzle/9004_rls_custodia.sql`:

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custodia TO app_role;

ALTER TABLE public.custodia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custodia FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS custodia_aislamiento ON public.custodia;
CREATE POLICY custodia_aislamiento ON public.custodia
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'custodia_tenant_no_vacio') THEN
    ALTER TABLE public.custodia ADD CONSTRAINT custodia_tenant_no_vacio CHECK (tenant_id <> '');
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'custodia_estado_valido') THEN
    ALTER TABLE public.custodia ADD CONSTRAINT custodia_estado_valido
      CHECK (estado_actual IN ('ingresado','apto_remate','entregado','rematado','dev_placa','subasta'));
  END IF;
END $$;
```

- [ ] **Step 5: SQL append-only del historial**

Crear `packages/db/drizzle/9005_historial_append_only.sql`:

```sql
GRANT SELECT, INSERT ON public.custodia_estado_historial TO app_role;
REVOKE UPDATE, DELETE ON public.custodia_estado_historial FROM app_role;

ALTER TABLE public.custodia_estado_historial ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custodia_estado_historial FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS historial_aislamiento ON public.custodia_estado_historial;
CREATE POLICY historial_aislamiento ON public.custodia_estado_historial
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

-- Append-only: reusa el patrón de bitacora_auditoria (9002).
CREATE OR REPLACE FUNCTION rechazar_mutacion_historial() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'custodia_estado_historial es append-only'; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_historial_append_only ON public.custodia_estado_historial;
CREATE TRIGGER trg_historial_append_only BEFORE UPDATE OR DELETE ON public.custodia_estado_historial
  FOR EACH ROW EXECUTE FUNCTION rechazar_mutacion_historial();

REVOKE TRUNCATE ON public.custodia_estado_historial FROM app_role, PUBLIC;

DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'historial_tenant_no_vacio') THEN
    ALTER TABLE public.custodia_estado_historial ADD CONSTRAINT historial_tenant_no_vacio CHECK (tenant_id <> '');
  END IF;
END $$;
```

- [ ] **Step 6: Aplicar migración + RLS**

Run:
```bash
pnpm --filter @plataforma/db run db:migrate
psql "${DATABASE_URL:-postgres://alertas:alertas_dev@localhost:5432/alertas}" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9004_rls_custodia.sql
psql "${DATABASE_URL:-postgres://alertas:alertas_dev@localhost:5432/alertas}" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9005_historial_append_only.sql
```
Expected: sin errores.

- [ ] **Step 7: Añadir cobertura de `custodia` al test de aislamiento**

En `packages/db/src/custodia-rls.test.ts`, dentro del `describe` existente, añadir:

```typescript
  it("el tenant A no puede leer una custodia del tenant B", async () => {
    await withTenant(sql, B, async (tx) => {
      await tx`INSERT INTO custodia (tenant_id, n_ingreso, fecha_ingreso) VALUES (${B}, 999001, now())`;
    });
    const rows = await withTenant(sql, A, async (tx) => tx`SELECT n_ingreso FROM custodia WHERE n_ingreso = 999001`);
    expect(rows.length).toBe(0);
    await withTenant(sql, B, async (tx) => { await tx`DELETE FROM custodia WHERE n_ingreso = 999001`; });
  });
```

- [ ] **Step 8: Escribir el test append-only del historial (falla si el trigger no está)**

Crear `packages/db/src/custodia-append-only.test.ts`:

```typescript
import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
import { withTenant } from "./tenant-context.js";

const appUrl = process.env.APP_DATABASE_URL ?? "postgres://app_role:app_dev@localhost:5432/alertas";
const sql = postgres(appUrl, { max: 5 });
const T = "tenant-hist";

afterAll(async () => {
  await sql.end();
});

describe("custodia_estado_historial es append-only", () => {
  it("permite INSERT pero rechaza UPDATE y DELETE", async () => {
    const cid = await withTenant(sql, T, async (tx) => {
      const [c] = await tx`INSERT INTO custodia (tenant_id, n_ingreso, fecha_ingreso) VALUES (${T}, 999100, now()) RETURNING id`;
      await tx`INSERT INTO custodia_estado_historial (tenant_id, custodia_id, estado) VALUES (${T}, ${c.id}, 'ingresado')`;
      return c.id as string;
    });

    await expect(
      withTenant(sql, T, async (tx) => { await tx`UPDATE custodia_estado_historial SET estado = 'entregado' WHERE custodia_id = ${cid}`; }),
    ).rejects.toThrow(/append-only/);

    await expect(
      withTenant(sql, T, async (tx) => { await tx`DELETE FROM custodia_estado_historial WHERE custodia_id = ${cid}`; }),
    ).rejects.toThrow(/append-only/);

    // Limpieza de la custodia (el historial no se puede borrar; se deja en la BD de dev).
    await withTenant(sql, T, async (tx) => { await tx`DELETE FROM custodia WHERE n_ingreso = 999100`; });
  });
});
```

- [ ] **Step 9: Correr ambos tests**

Run: `pnpm --filter @plataforma/db exec vitest run src/custodia-rls.test.ts src/custodia-append-only.test.ts`
Expected: PASS en ambos. El UPDATE/DELETE del historial debe lanzar `append-only`.

- [ ] **Step 10: Commit**

```bash
git add packages/db/src/schema/custodia.ts packages/db/src/schema/index.ts packages/db/drizzle.config.ts packages/db/drizzle/ packages/db/src/custodia-rls.test.ts packages/db/src/custodia-append-only.test.ts
git commit -m "$(cat <<'EOF'
feat(db): tabla custodia + historial append-only con RLS forzada (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 6: Esquema de satélites (`propietario`, `pago_arancel`, `entrega`, `adjunto`) + RLS

**Files:**
- Create: `packages/db/src/schema/custodia-satelites.ts`
- Modify: `packages/db/src/schema/index.ts`
- Modify: `packages/db/drizzle.config.ts`
- Create: `packages/db/drizzle/9006_rls_satelites.sql`
- Modify: `packages/db/src/custodia-rls.test.ts` (cobertura de `propietario`)

**Interfaces:**
- Produces:
  - `propietario` — `id`, `tenant_id`, `custodia_id`, `nombre_cifrado`, `rut_cifrado`, `rut_bidx`, `created_at`. Index `(tenant_id, rut_bidx)`.
  - `pagoArancel` — `id`, `tenant_id`, `custodia_id`, `numero_comprobante`, `fecha_pago`, `monto` (int, nullable), `created_at`.
  - `entrega` — `id`, `tenant_id`, `custodia_id`, `fecha`, `receptor_nombre_cifrado`, `receptor_rut_cifrado`, `receptor_rut_bidx`, `acta_ref`, `created_at`.
  - `adjunto` — `id`, `tenant_id`, `custodia_id`, `tipo`, `storage_ref`, `hash`, `created_at`.

- [ ] **Step 1: Definir el esquema**

Crear `packages/db/src/schema/custodia-satelites.ts`:

```typescript
import { pgTable, uuid, text, integer, timestamp, index } from "drizzle-orm/pg-core";

export const propietario = pgTable(
  "propietario",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    nombreCifrado: text("nombre_cifrado").notNull(),
    rutCifrado: text("rut_cifrado").notNull(),
    rutBidx: text("rut_bidx").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_propietario_tenant").on(t.tenantId), index("idx_propietario_rut_bidx").on(t.tenantId, t.rutBidx)],
);

export const pagoArancel = pgTable(
  "pago_arancel",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    numeroComprobante: text("numero_comprobante").notNull(),
    fechaPago: timestamp("fecha_pago", { withTimezone: true }).notNull(),
    monto: integer("monto"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_pago_custodia").on(t.tenantId, t.custodiaId)],
);

export const entrega = pgTable(
  "entrega",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    fecha: timestamp("fecha", { withTimezone: true }).notNull(),
    receptorNombreCifrado: text("receptor_nombre_cifrado"),
    receptorRutCifrado: text("receptor_rut_cifrado"),
    receptorRutBidx: text("receptor_rut_bidx"),
    actaRef: text("acta_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_entrega_custodia").on(t.tenantId, t.custodiaId)],
);

export const adjunto = pgTable(
  "adjunto",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    tipo: text("tipo").notNull(),
    storageRef: text("storage_ref").notNull(),
    hash: text("hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_adjunto_custodia").on(t.tenantId, t.custodiaId)],
);
```

- [ ] **Step 2: Registrar en barrel y drizzle.config**

En `packages/db/src/schema/index.ts` añadir `export * from "./custodia-satelites.js";`. En `drizzle.config.ts` añadir `"./src/schema/custodia-satelites.ts"` al array.

- [ ] **Step 3: Generar la migración**

Run: `pnpm --filter @plataforma/db run db:generate`
Expected: `CREATE TABLE propietario, pago_arancel, entrega, adjunto` con sus índices.

- [ ] **Step 4: SQL de RLS de satélites**

Crear `packages/db/drizzle/9006_rls_satelites.sql`:

```sql
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['propietario','pago_arancel','entrega','adjunto'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO app_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_aislamiento', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I USING (tenant_id = current_setting(''app.tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true))',
      t || '_aislamiento', t
    );
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = t || '_tenant_no_vacio') THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (tenant_id <> '''')', t, t || '_tenant_no_vacio');
    END IF;
  END LOOP;
END $$;
```

- [ ] **Step 5: Aplicar migración + RLS**

Run:
```bash
pnpm --filter @plataforma/db run db:migrate
psql "${DATABASE_URL:-postgres://alertas:alertas_dev@localhost:5432/alertas}" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9006_rls_satelites.sql
```
Expected: sin errores.

- [ ] **Step 6: Añadir cobertura de `propietario` (PII) al test de aislamiento**

En `packages/db/src/custodia-rls.test.ts`, añadir dentro del `describe`:

```typescript
  it("el tenant A no ve al propietario (PII) del tenant B", async () => {
    const cid = await withTenant(sql, B, async (tx) => {
      const [c] = await tx`INSERT INTO custodia (tenant_id, n_ingreso, fecha_ingreso) VALUES (${B}, 999200, now()) RETURNING id`;
      await tx`INSERT INTO propietario (tenant_id, custodia_id, nombre_cifrado, rut_cifrado, rut_bidx) VALUES (${B}, ${c.id}, 'x', 'y', 'z')`;
      return c.id as string;
    });
    const rows = await withTenant(sql, A, async (tx) => tx`SELECT custodia_id FROM propietario`);
    expect(rows.some((r) => r.custodia_id === cid)).toBe(false);
    await withTenant(sql, B, async (tx) => { await tx`DELETE FROM propietario WHERE custodia_id = ${cid}`; });
    await withTenant(sql, B, async (tx) => { await tx`DELETE FROM custodia WHERE n_ingreso = 999200`; });
  });
```

- [ ] **Step 7: Correr el test**

Run: `pnpm --filter @plataforma/db exec vitest run src/custodia-rls.test.ts`
Expected: PASS con el nuevo caso de propietario incluido.

- [ ] **Step 8: Commit**

```bash
git add packages/db/src/schema/custodia-satelites.ts packages/db/src/schema/index.ts packages/db/drizzle.config.ts packages/db/drizzle/ packages/db/src/custodia-rls.test.ts
git commit -m "$(cat <<'EOF'
feat(db): satelites de custodia (propietario/pago/entrega/adjunto) con RLS (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 7: Esquema de remate (`remate`, `remate_item`) + RLS + verificación integral

**Files:**
- Create: `packages/db/src/schema/remate.ts`
- Modify: `packages/db/src/schema/index.ts`
- Modify: `packages/db/drizzle.config.ts`
- Create: `packages/db/drizzle/9007_rls_remate.sql`
- Modify: `packages/db/drizzle/README.md`
- Test: `packages/db/src/custodia-rls.test.ts` (cobertura de `remate_item`)

**Interfaces:**
- Produces:
  - `remate` — `id`, `tenant_id`, `nombre`, `decreto`, `fecha`, `tribunal`, `created_at`.
  - `remateItem` — `id`, `tenant_id`, `remate_id`, `custodia_id`, `n_orden` (int), `propietario_id`, `created_at`.

- [ ] **Step 1: Definir el esquema**

Crear `packages/db/src/schema/remate.ts`:

```typescript
import { pgTable, uuid, text, integer, timestamp, index } from "drizzle-orm/pg-core";

export const remate = pgTable(
  "remate",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    nombre: text("nombre").notNull(),
    decreto: text("decreto"),
    fecha: timestamp("fecha", { withTimezone: true }),
    tribunal: text("tribunal"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_remate_tenant").on(t.tenantId)],
);

export const remateItem = pgTable(
  "remate_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    remateId: uuid("remate_id").notNull(),
    custodiaId: uuid("custodia_id").notNull(),
    nOrden: integer("n_orden"),
    propietarioId: uuid("propietario_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_remate_item_remate").on(t.tenantId, t.remateId), index("idx_remate_item_custodia").on(t.tenantId, t.custodiaId)],
);
```

- [ ] **Step 2: Registrar en barrel y drizzle.config**

`export * from "./remate.js";` en el barrel; `"./src/schema/remate.ts"` en el array de `drizzle.config.ts`.

- [ ] **Step 3: Generar la migración**

Run: `pnpm --filter @plataforma/db run db:generate`
Expected: `CREATE TABLE remate, remate_item`.

- [ ] **Step 4: SQL de RLS de remate**

Crear `packages/db/drizzle/9007_rls_remate.sql`:

```sql
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['remate','remate_item'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO app_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_aislamiento', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I USING (tenant_id = current_setting(''app.tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true))',
      t || '_aislamiento', t
    );
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = t || '_tenant_no_vacio') THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (tenant_id <> '''')', t, t || '_tenant_no_vacio');
    END IF;
  END LOOP;
END $$;
```

- [ ] **Step 5: Aplicar migración + RLS**

Run:
```bash
pnpm --filter @plataforma/db run db:migrate
psql "${DATABASE_URL:-postgres://alertas:alertas_dev@localhost:5432/alertas}" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9007_rls_remate.sql
```
Expected: sin errores.

- [ ] **Step 6: Añadir cobertura de `remate_item` al test de aislamiento**

En `packages/db/src/custodia-rls.test.ts`, añadir:

```typescript
  it("el tenant A no ve items de remate del tenant B", async () => {
    await withTenant(sql, B, async (tx) => {
      const [r] = await tx`INSERT INTO remate (tenant_id, nombre) VALUES (${B}, '2° REMATE 2026') RETURNING id`;
      const [c] = await tx`INSERT INTO custodia (tenant_id, n_ingreso, fecha_ingreso) VALUES (${B}, 999300, now()) RETURNING id`;
      await tx`INSERT INTO remate_item (tenant_id, remate_id, custodia_id, n_orden) VALUES (${B}, ${r.id}, ${c.id}, 1)`;
    });
    const rows = await withTenant(sql, A, async (tx) => tx`SELECT id FROM remate_item`);
    expect(rows.length).toBe(0);
    await withTenant(sql, B, async (tx) => {
      await tx`DELETE FROM remate_item WHERE tenant_id = ${B}`;
      await tx`DELETE FROM custodia WHERE n_ingreso = 999300`;
      await tx`DELETE FROM remate WHERE nombre = '2° REMATE 2026'`;
    });
  });
```

- [ ] **Step 7: Documentar 9003–9007 en el README de replay**

En `packages/db/drizzle/README.md`, en la sección "Contenido:", añadir:

```markdown
- **9003**: RLS forzada + política de aislamiento en los 8 catálogos de custodia.
- **9004**: RLS forzada en `custodia` + CHECK de `estado_actual` válido.
- **9005**: `custodia_estado_historial` append-only (GRANT SELECT/INSERT, trigger anti-mutación, REVOKE TRUNCATE).
- **9006**: RLS forzada en satélites (`propietario`, `pago_arancel`, `entrega`, `adjunto`).
- **9007**: RLS forzada en `remate` y `remate_item`.
```

Y en el bloque de comandos psql, añadir las 5 líneas `9003`–`9007` a la secuencia (después de `9002`).

- [ ] **Step 8: Verificación integral de la Fase 1**

Run:
```bash
pnpm --filter @plataforma/contracts test
pnpm --filter @plataforma/db exec vitest run src/custodia-rls.test.ts src/custodia-append-only.test.ts src/rls-isolation.test.ts src/auditoria-append-only.test.ts
pnpm turbo run build lint typecheck --filter=@plataforma/contracts --filter=@plataforma/db
```
Expected: todos los tests en verde (incluidos los de SP-1 que no deben romperse); build/lint/typecheck verdes.

- [ ] **Step 9: Commit**

```bash
git add packages/db/src/schema/remate.ts packages/db/src/schema/index.ts packages/db/drizzle.config.ts packages/db/drizzle/ packages/db/src/custodia-rls.test.ts
git commit -m "$(cat <<'EOF'
feat(db): remate y remate_item con RLS; documenta replay 9003-9007 (TDD)

Cierra la Fase 1 de SP-CV: capa de datos + validacion + contratos.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Self-Review (cobertura vs. spec)

- **Esquema `custodia-vehicular` con RLS/append-only** → Tasks 4–7. ✅
- **Validación RUT (DV) + patente chilena** → Tasks 1–2. ✅
- **DTOs Zod en `contracts`** → Task 3. ✅
- **PII: columnas `*_cifrado` + `*_bidx`** → Tasks 5–6 (columnas definidas; cifrado real = Fase 2). ✅
- **Máquina de estados canónica** → Task 3 (`esTransicionValida`) + CHECK en 9004. ✅
- **Catálogos por tenant** → Task 4. ✅
- **Enlace con alerta** → columna `alerta_id` en Task 5. ✅
- **Aislamiento de tenant probado** → `custodia-rls.test.ts` cubre catálogo, custodia, propietario (PII) y remate_item. ✅
- **Historial append-only** → `custodia-append-only.test.ts`. ✅

**Fuera de esta fase (van en fases siguientes):** cifrado/descifrado real de PII y búsqueda por blind index (Fase 2, capa API); regla de 30 días (job, Fase 2); adjuntos en object storage (Fase 2); UI/PWA (Fase 4); ETL histórico (Fase 5). Ver el roadmap en el spec y en el mensaje de handoff.

**Nota de tipos:** los nombres de columna snake_case en SQL (`n_ingreso`, `patente_bidx`, `estado_actual`) y sus propiedades camelCase en Drizzle (`nIngreso`, `patenteBidx`, `estadoActual`) se mantienen consistentes entre tareas. `crearCustodiaSchema` usa `estadoActual` (default `ingresado`), coherente con la columna `estado_actual` default `'ingresado'`.
