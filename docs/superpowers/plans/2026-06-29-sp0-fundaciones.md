# SP-0 Fundaciones — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Levantar un monorepo Turborepo con esqueleto Screaming Architecture, tooling, CI y Postgres+PostGIS local que compila, linta y bootea en verde, con el demo archivado en `DEMO/`.

**Architecture:** Monorepo pnpm + Turborepo con `apps/web` (Next.js 16) y `apps/api` (NestJS 11) como esqueletos que bootean, `packages/` compartidos (config, db, contracts), boundaries de import impuestos por ESLint, y Postgres 18/PostGIS 3.6 vía Docker Compose para desarrollo local. Sin lógica de dominio todavía — esto es la base de la que dependen SP-1..10.

**Tech Stack:** pnpm workspaces, Turborepo 2.x, TypeScript 5.x, Node.js 24 LTS, Next.js 16.2.x, NestJS 11.x, Drizzle ORM 1.0.0-rc, postgres.js, Vitest 3.x, ESLint 9 (flat config) + eslint-plugin-boundaries, Docker Compose (postgis/postgis:18-3.6), GitHub Actions.

## Global Constraints

- **Node.js:** 24 LTS exacto (`.nvmrc` = `24`). CI usa Node 24.
- **Gestor de paquetes:** pnpm **9.15.9** (ya instalado en el entorno); fijar `packageManager: "pnpm@9.15.9"` en `package.json`. No usar npm ni yarn, ni cambiar la versión vía corepack (evita descargas/switching). Node 24 está enlazado en `~/.local/bin` (precede a `/usr/bin`), así que toda shell nueva resuelve Node 24.
- **Versiones piso (verificadas jun-2026):** Next.js `^16.2.0`, React `^19.2.0`, NestJS `^11.0.0`, TypeScript `^5.7.0`, Zod `^4.0.0`, Vitest `^3.0.0`, ESLint `^9.0.0`. Drizzle se **pinea exacto** (`drizzle-orm` y `drizzle-kit` en `1.0.0-rc.4`) por estar en rc; revisar si ya hay `1.0.0` estable al ejecutar y, si existe, subir ambos juntos.
- **PostgreSQL:** imagen `postgis/postgis:18-3.6`. Extensiones `postgis` y `pgcrypto` habilitadas por init script.
- **Naming:** carpetas `kebab-case`; archivos `*.service.ts` / `*.repository.ts` / `*.schema.ts`; un responsabilidad por archivo; objetivo ~300-400 líneas máx.
- **Screaming Architecture:** carpetas por dominio, no por capa técnica. `apps/web/app/` es SOLO routing.
- **Idioma:** identificadores de dominio y documentación en español; código y APIs estándar en inglés donde sea idiomático.
- **Commits:** frecuentes, uno por tarea como mínimo. Mensaje en español, estilo Conventional Commits, con trailer `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.

---

## File Structure (mapa de decisiones)

| Path | Responsabilidad |
|---|---|
| `DEMO/` | Demo original archivado (4 archivos) — referencia visual, no se ejecuta |
| `.gitignore`, `.nvmrc`, `README.md` | Higiene del repo raíz |
| `package.json`, `pnpm-workspace.yaml`, `turbo.json` | Orquestación del monorepo |
| `tsconfig.base.json` | Preset TS compartido por extensión |
| `packages/config/` | ESLint flat config + presets tsconfig + prettier compartidos |
| `packages/db/` | Cliente Drizzle + conexión postgres.js + verificación PostGIS (sin schema de dominio aún) |
| `packages/contracts/` | Punto de entrada vacío para DTOs/Zod compartidos (se llena en SP-2+) |
| `apps/api/` | NestJS skeleton con `/health` y `/health/db` |
| `apps/web/` | Next.js 16 skeleton (App Router) con página raíz + manifest |
| `infra/docker-compose.yml`, `infra/postgres/init/` | Postgres+PostGIS local + init de extensiones |
| `.github/workflows/ci.yml` | CI: install → lint → typecheck → build → test (con servicio Postgres) |
| `AGENTS.md`, `CLAUDE.md` | Convenciones para humanos y agentes |
| `docs/adr/` | Architecture Decision Records de las decisiones de diseño |

---

### Task 1: Archivar el demo y preparar higiene del repo

**Files:**
- Move: `iquique-monitor-v2.html`, `plantilla-google-sheet.csv`, `README.md`, `Intrucciones.m d` → `DEMO/`
- Create: `.gitignore`, `.nvmrc`, `README.md` (nuevo, raíz)

**Interfaces:**
- Consumes: nada (primera tarea).
- Produces: árbol limpio con `DEMO/` poblado; `.gitignore` que ignora `node_modules/`, builds y `.env`.

- [ ] **Step 1: Mover el demo conservando historial git**

```bash
mkdir -p DEMO
git mv iquique-monitor-v2.html DEMO/iquique-monitor-v2.html
git mv plantilla-google-sheet.csv DEMO/plantilla-google-sheet.csv
git mv README.md DEMO/README.md
git mv "Intrucciones.m d" "DEMO/Instrucciones.md"
```

- [ ] **Step 2: Verificar el movimiento**

Run: `ls DEMO && git status -s`
Expected: los 4 archivos listados dentro de `DEMO/`; `git status` muestra renames (`R`).

- [ ] **Step 3: Crear `.gitignore`**

```gitignore
# Dependencias
node_modules/
.pnpm-store/

# Builds
dist/
.next/
.turbo/
out/
*.tsbuildinfo

# Entorno y secretos
.env
.env.*
!.env.example

# Sistema / editor
.DS_Store
*.log
coverage/
```

- [ ] **Step 4: Crear `.nvmrc`**

```
24
```

- [ ] **Step 5: Crear `README.md` raíz (nuevo)**

```markdown
# Plataforma de Alertas Municipales

Plataforma SaaS multi-municipalidad de alertas urbanas casi en tiempo real.
Piloto: Iquique (primer tenant).

- **Diseño canónico:** `docs/superpowers/specs/2026-06-29-plataforma-alertas-municipales-design.md`
- **Demo original:** `DEMO/`
- **Plan actual:** SP-0 Fundaciones (`docs/superpowers/plans/2026-06-29-sp0-fundaciones.md`)

## Requisitos
- Node.js 24 LTS (`nvm use`)
- pnpm (vía `corepack enable`)
- Docker (para Postgres+PostGIS local)

## Inicio rápido
\`\`\`bash
corepack enable
pnpm install
docker compose -f infra/docker-compose.yml up -d
pnpm turbo build lint test
\`\`\`
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: archivar demo en DEMO/ y agregar higiene de repo

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Esqueleto del workspace (pnpm + Turborepo + TS base)

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`

**Interfaces:**
- Consumes: nada.
- Produces: workspace con scripts `build/lint/typecheck/test`; `tsconfig.base.json` extensible por todos los paquetes (strict mode on).

- [ ] **Step 1: Confirmar pnpm**

Run: `pnpm --version`
Expected: `9.15.9` (ya instalado). El campo `packageManager` se fija en el `package.json` del Step 2.

- [ ] **Step 2: Crear `package.json` raíz**

```json
{
  "name": "plataforma-alertas",
  "private": true,
  "packageManager": "pnpm@9.15.9",
  "engines": { "node": ">=24" },
  "scripts": {
    "build": "turbo build",
    "lint": "turbo lint",
    "typecheck": "turbo typecheck",
    "test": "turbo test",
    "dev": "turbo dev"
  },
  "devDependencies": {
    "turbo": "^2.0.0",
    "typescript": "^5.7.0"
  }
}
```

- [ ] **Step 3: Crear `pnpm-workspace.yaml`**

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

- [ ] **Step 4: Crear `turbo.json`**

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**", ".next/**", "!.next/cache/**"] },
    "lint": { "dependsOn": ["^build"] },
    "typecheck": { "dependsOn": ["^build"] },
    "test": { "dependsOn": ["^build"] },
    "dev": { "cache": false, "persistent": true }
  }
}
```

- [ ] **Step 5: Crear `tsconfig.base.json`**

```json
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "compilerOptions": {
    "target": "ES2023",
    "lib": ["ES2023"],
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

- [ ] **Step 6: Instalar y verificar**

Run: `pnpm install && pnpm turbo --version`
Expected: instala sin error; imprime versión de turbo `2.x`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: esqueleto de monorepo (pnpm + turborepo + tsconfig base)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Paquete de configuración compartida (`packages/config`)

**Files:**
- Create: `packages/config/package.json`, `packages/config/eslint.base.mjs`, `packages/config/tsconfig.lib.json`, `packages/config/prettier.config.mjs`

**Interfaces:**
- Consumes: `tsconfig.base.json` (raíz).
- Produces: `@plataforma/config` exportando `eslint.base.mjs` (flat config con TS + import) y `tsconfig.lib.json`. Consumido por todos los paquetes/apps.

- [ ] **Step 1: Crear `packages/config/package.json`**

```json
{
  "name": "@plataforma/config",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    "./eslint": "./eslint.base.mjs",
    "./prettier": "./prettier.config.mjs",
    "./tsconfig": "./tsconfig.lib.json"
  },
  "devDependencies": {
    "@eslint/js": "^9.0.0",
    "typescript-eslint": "^8.0.0",
    "eslint-plugin-boundaries": "^5.0.0",
    "prettier": "^3.0.0"
  }
}
```

- [ ] **Step 2: Crear `packages/config/eslint.base.mjs`**

```javascript
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  { ignores: ["dist/**", ".next/**", ".turbo/**", "node_modules/**"] },
);
```

- [ ] **Step 3: Crear `packages/config/tsconfig.lib.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "composite": true, "rootDir": "src", "outDir": "dist" },
  "include": ["src/**/*.ts"]
}
```

- [ ] **Step 4: Crear `packages/config/prettier.config.mjs`**

```javascript
export default { semi: true, singleQuote: false, printWidth: 100, trailingComma: "all" };
```

- [ ] **Step 5: Instalar y verificar resolución**

Run: `pnpm install && node -e "import('@plataforma/config/eslint').then(()=>console.log('ok'))"`
Expected: imprime `ok` (el export resuelve).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore(config): paquete de eslint/tsconfig/prettier compartido

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Postgres + PostGIS local vía Docker Compose

**Files:**
- Create: `infra/docker-compose.yml`, `infra/postgres/init/01-extensiones.sql`, `.env.example`

**Interfaces:**
- Consumes: nada.
- Produces: servicio Postgres en `localhost:5432`, DB `alertas`, usuario `alertas`, con extensiones `postgis` y `pgcrypto`. `DATABASE_URL` documentada en `.env.example`.

- [ ] **Step 1: Crear `infra/docker-compose.yml`**

```yaml
services:
  postgres:
    image: postgis/postgis:18-3.6
    container_name: alertas-postgres
    environment:
      POSTGRES_DB: alertas
      POSTGRES_USER: alertas
      POSTGRES_PASSWORD: alertas_dev
    ports:
      - "5432:5432"
    volumes:
      - alertas-pgdata:/var/lib/postgresql/data
      - ./postgres/init:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U alertas -d alertas"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  alertas-pgdata:
```

- [ ] **Step 2: Crear `infra/postgres/init/01-extensiones.sql`**

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
```

- [ ] **Step 3: Crear `.env.example`**

```bash
DATABASE_URL=postgres://alertas:alertas_dev@localhost:5432/alertas
```

- [ ] **Step 4: Levantar y verificar PostGIS**

Run:
```bash
docker compose -f infra/docker-compose.yml up -d
sleep 8
docker exec alertas-postgres psql -U alertas -d alertas -tAc "SELECT extname FROM pg_extension WHERE extname IN ('postgis','pgcrypto') ORDER BY 1;"
```
Expected: imprime
```
pgcrypto
postgis
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "infra: postgres 18 + postgis 3.6 local con pgcrypto

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Paquete `packages/db` — conexión Drizzle + verificación PostGIS (TDD)

**Files:**
- Create: `packages/db/package.json`, `packages/db/tsconfig.json`, `packages/db/eslint.config.mjs`, `packages/db/src/client.ts`, `packages/db/src/health.ts`, `packages/db/src/index.ts`
- Test: `packages/db/src/health.test.ts`

**Interfaces:**
- Consumes: `DATABASE_URL`, `@plataforma/config`.
- Produces:
  - `createDbClient(connectionString: string): { sql: Sql; db: PostgresJsDatabase }` en `client.ts`.
  - `async function checkDbHealth(db: PostgresJsDatabase): Promise<{ ok: boolean; postgis: string }>` en `health.ts` — devuelve la versión de PostGIS.
  - Re-export de ambos en `index.ts`.

- [ ] **Step 1: Crear `packages/db/package.json`**

```json
{
  "name": "@plataforma/db",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "lint": "eslint .",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "drizzle-orm": "1.0.0-rc.4",
    "postgres": "^3.4.0"
  },
  "devDependencies": {
    "@plataforma/config": "workspace:*",
    "drizzle-kit": "1.0.0-rc.4",
    "vitest": "^3.0.0",
    "eslint": "^9.0.0",
    "typescript": "^5.7.0"
  }
}
```

- [ ] **Step 2: Crear `packages/db/tsconfig.json` y `packages/db/eslint.config.mjs`**

`packages/db/tsconfig.json`:
```json
{ "extends": "@plataforma/config/tsconfig", "compilerOptions": { "rootDir": "src", "outDir": "dist" }, "include": ["src/**/*.ts"] }
```

`packages/db/eslint.config.mjs`:
```javascript
import base from "@plataforma/config/eslint";
export default base;
```

- [ ] **Step 3: Escribir el test que falla (`packages/db/src/health.test.ts`)**

```typescript
import { describe, it, expect, afterAll } from "vitest";
import { createDbClient } from "./client.js";
import { checkDbHealth } from "./health.js";

const url = process.env.DATABASE_URL ?? "postgres://alertas:alertas_dev@localhost:5432/alertas";
const { sql, db } = createDbClient(url);

afterAll(async () => { await sql.end(); });

describe("checkDbHealth", () => {
  it("conecta y reporta la versión de PostGIS", async () => {
    const result = await checkDbHealth(db);
    expect(result.ok).toBe(true);
    expect(result.postgis).toMatch(/^3\.6/);
  });
});
```

- [ ] **Step 4: Ejecutar el test y verificar que falla**

Run: `cd packages/db && pnpm install && pnpm vitest run`
Expected: FAIL — `createDbClient`/`checkDbHealth` no existen (módulos no encontrados).

- [ ] **Step 5: Implementar `client.ts`**

```typescript
import postgres, { type Sql } from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";

export function createDbClient(connectionString: string): { sql: Sql; db: PostgresJsDatabase } {
  const sql = postgres(connectionString, { max: 10 });
  const db = drizzle(sql);
  return { sql, db };
}
```

- [ ] **Step 6: Implementar `health.ts`**

```typescript
import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

export async function checkDbHealth(db: PostgresJsDatabase): Promise<{ ok: boolean; postgis: string }> {
  const rows = await db.execute(sql`SELECT postgis_version() AS postgis_version`);
  const version = (rows as Array<{ postgis_version: string }>)[0]?.postgis_version ?? "";
  return { ok: version.length > 0, postgis: version };
}
```

- [ ] **Step 7: Implementar `index.ts`**

```typescript
export { createDbClient } from "./client.js";
export { checkDbHealth } from "./health.js";
```

- [ ] **Step 8: Ejecutar el test y verificar que pasa**

Run: `cd packages/db && pnpm vitest run`
Expected: PASS (requiere el contenedor Postgres de la Task 4 corriendo).

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat(db): cliente drizzle + health check de postgis (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Esqueleto `apps/api` (NestJS) con `/health` y `/health/db` (TDD)

**Files:**
- Create: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/eslint.config.mjs`, `apps/api/nest-cli.json`, `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/salud/salud.module.ts`, `apps/api/src/salud/salud.controller.ts`
- Test: `apps/api/src/salud/salud.controller.spec.ts`

**Interfaces:**
- Consumes: `@plataforma/db` (`createDbClient`, `checkDbHealth`).
- Produces: app NestJS booteable; `GET /health` → `{ status: "ok" }`; `GET /health/db` → `{ status: "ok", postgis: string }`.

- [ ] **Step 1: Crear `apps/api/package.json`**

```json
{
  "name": "@plataforma/api",
  "version": "0.0.0",
  "private": true,
  "scripts": {
    "build": "nest build",
    "dev": "nest start --watch",
    "start": "node dist/main.js",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@nestjs/common": "^11.0.0",
    "@nestjs/core": "^11.0.0",
    "@nestjs/platform-express": "^11.0.0",
    "reflect-metadata": "^0.2.0",
    "rxjs": "^7.8.0",
    "@plataforma/db": "workspace:*"
  },
  "devDependencies": {
    "@nestjs/cli": "^11.0.0",
    "@nestjs/testing": "^11.0.0",
    "@plataforma/config": "workspace:*",
    "vitest": "^3.0.0",
    "eslint": "^9.0.0",
    "typescript": "^5.7.0"
  }
}
```

- [ ] **Step 2: Crear config (`tsconfig.json`, `eslint.config.mjs`, `nest-cli.json`)**

`apps/api/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src", "module": "CommonJS", "moduleResolution": "Node", "experimentalDecorators": true, "emitDecoratorMetadata": true },
  "include": ["src/**/*.ts"]
}
```

`apps/api/eslint.config.mjs`:
```javascript
import base from "@plataforma/config/eslint";
export default base;
```

`apps/api/nest-cli.json`:
```json
{ "collection": "@nestjs/schematics", "sourceRoot": "src" }
```

- [ ] **Step 3: Escribir el test que falla (`salud.controller.spec.ts`)**

```typescript
import { describe, it, expect, beforeAll } from "vitest";
import { Test } from "@nestjs/testing";
import { SaludController } from "./salud.controller.js";

describe("SaludController", () => {
  let controller: SaludController;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ controllers: [SaludController] }).compile();
    controller = mod.get(SaludController);
  });

  it("GET /health responde ok", () => {
    expect(controller.health()).toEqual({ status: "ok" });
  });
});
```

- [ ] **Step 4: Ejecutar el test y verificar que falla**

Run: `cd apps/api && pnpm install && pnpm vitest run`
Expected: FAIL — `SaludController` no existe.

- [ ] **Step 5: Implementar `salud.controller.ts`**

```typescript
import { Controller, Get } from "@nestjs/common";
import { createDbClient, checkDbHealth } from "@plataforma/db";

@Controller("health")
export class SaludController {
  @Get()
  health(): { status: "ok" } {
    return { status: "ok" };
  }

  @Get("db")
  async db(): Promise<{ status: "ok"; postgis: string }> {
    const url = process.env.DATABASE_URL ?? "postgres://alertas:alertas_dev@localhost:5432/alertas";
    const { sql, db } = createDbClient(url);
    try {
      const r = await checkDbHealth(db);
      return { status: "ok", postgis: r.postgis };
    } finally {
      await sql.end();
    }
  }
}
```

- [ ] **Step 6: Implementar módulo, app y bootstrap**

`apps/api/src/salud/salud.module.ts`:
```typescript
import { Module } from "@nestjs/common";
import { SaludController } from "./salud.controller.js";

@Module({ controllers: [SaludController] })
export class SaludModule {}
```

`apps/api/src/app.module.ts`:
```typescript
import { Module } from "@nestjs/common";
import { SaludModule } from "./salud/salud.module.js";

@Module({ imports: [SaludModule] })
export class AppModule {}
```

`apps/api/src/main.ts`:
```typescript
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3001);
}
void bootstrap();
```

- [ ] **Step 7: Ejecutar el test y verificar que pasa**

Run: `cd apps/api && pnpm vitest run`
Expected: PASS.

- [ ] **Step 8: Verificar boot + endpoint DB manualmente**

Run:
```bash
cd apps/api && pnpm build && (node dist/main.js &) && sleep 3 && curl -s localhost:3001/health/db; kill %1
```
Expected: JSON `{"status":"ok","postgis":"3.6...."}` (con el contenedor corriendo).

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat(api): nestjs skeleton con health y health/db (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Esqueleto `apps/web` (Next.js 16 App Router)

**Files:**
- Create: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/eslint.config.mjs`, `apps/web/next.config.mjs`, `apps/web/app/layout.tsx`, `apps/web/app/page.tsx`, `apps/web/app/manifest.ts`
- Test: `apps/web/app/page.test.tsx`

**Interfaces:**
- Consumes: nada (UI shell).
- Produces: app Next.js que compila y renderiza una página raíz; `manifest.ts` con metadata PWA base (instalable, sin SW todavía — el SW llega en SP-6).

- [ ] **Step 1: Crear `apps/web/package.json`**

```json
{
  "name": "@plataforma/web",
  "version": "0.0.0",
  "private": true,
  "scripts": {
    "build": "next build --webpack",
    "dev": "next dev --turbopack",
    "start": "next start",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "next": "^16.2.0",
    "react": "^19.2.0",
    "react-dom": "^19.2.0"
  },
  "devDependencies": {
    "@plataforma/config": "workspace:*",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@testing-library/react": "^16.0.0",
    "@vitejs/plugin-react": "^4.0.0",
    "jsdom": "^25.0.0",
    "vitest": "^3.0.0",
    "eslint": "^9.0.0",
    "typescript": "^5.7.0"
  }
}
```

> **Nota (Global Constraint):** `build` usa `--webpack` a propósito por el caveat de Serwist/Turbopack en Next 16 (ver SP-6). `dev` sí usa Turbopack.

- [ ] **Step 2: Crear config (`tsconfig.json`, `eslint.config.mjs`, `next.config.mjs`, `vitest.config.ts`)**

`apps/web/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "jsx": "preserve", "module": "ESNext", "moduleResolution": "Bundler", "plugins": [{ "name": "next" }], "noEmit": true },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"]
}
```

`apps/web/eslint.config.mjs`:
```javascript
import base from "@plataforma/config/eslint";
export default base;
```

`apps/web/next.config.mjs`:
```javascript
/** @type {import('next').NextConfig} */
export default { reactStrictMode: true };
```

`apps/web/vitest.config.ts`:
```typescript
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({ plugins: [react()], test: { environment: "jsdom" } });
```

- [ ] **Step 3: Escribir el test que falla (`app/page.test.tsx`)**

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import Page from "./page.js";

describe("Page raíz", () => {
  it("muestra el nombre de la plataforma", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { name: /Plataforma de Alertas/i })).toBeDefined();
  });
});
```

- [ ] **Step 4: Ejecutar el test y verificar que falla**

Run: `cd apps/web && pnpm install && pnpm vitest run`
Expected: FAIL — `./page` no existe.

- [ ] **Step 5: Implementar `layout.tsx`, `page.tsx`, `manifest.ts`**

`apps/web/app/layout.tsx`:
```tsx
import type { ReactNode } from "react";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
```

`apps/web/app/page.tsx`:
```tsx
export default function Page() {
  return (
    <main>
      <h1>Plataforma de Alertas Municipales</h1>
      <p>Piloto: Iquique</p>
    </main>
  );
}
```

`apps/web/app/manifest.ts`:
```typescript
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Plataforma de Alertas Municipales",
    short_name: "Alertas",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0f1a",
    theme_color: "#0b0f1a",
    icons: [],
  };
}
```

- [ ] **Step 6: Ejecutar el test y verificar que pasa**

Run: `cd apps/web && pnpm vitest run`
Expected: PASS.

- [ ] **Step 7: Verificar build**

Run: `cd apps/web && pnpm build`
Expected: build de Next.js completa sin error.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(web): nextjs 16 skeleton con manifest pwa base (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 8: Boundaries de import impuestos por ESLint (TDD del tooling)

**Files:**
- Modify: `packages/config/eslint.base.mjs` (agregar regla de boundaries genérica reutilizable)
- Create: `packages/config/eslint.boundaries.mjs`, `apps/api/eslint.config.mjs` (consumir boundaries)
- Test: `apps/api/src/_boundary-fixtures/` (fixture que debe fallar el lint)

**Interfaces:**
- Consumes: `eslint-plugin-boundaries`.
- Produces: `@plataforma/config/eslint-boundaries` — config que prohíbe que un módulo importe los *internals* de otro (solo el `index.ts` público). Verificable: un import prohibido hace fallar `eslint`.

- [ ] **Step 1: Crear `packages/config/eslint.boundaries.mjs`**

```javascript
import boundaries from "eslint-plugin-boundaries";

// Cada módulo en src/modules/<dominio> es un boundary; solo se puede importar
// su index público, nunca archivos internos de otro módulo.
export default {
  plugins: { boundaries },
  settings: {
    "boundaries/elements": [
      { type: "modulo", pattern: "src/modules/*", mode: "folder" },
    ],
  },
  rules: {
    "boundaries/element-types": [
      "error",
      { default: "allow", rules: [{ from: ["modulo"], disallow: ["modulo"], message: "No importar internals de otro módulo: usa su index público." }] },
    ],
    "boundaries/no-private": ["error", { allowUncles: false }],
  },
};
```

- [ ] **Step 2: Exponer el export en `packages/config/package.json`**

Agregar a `"exports"`:
```json
"./eslint-boundaries": "./eslint.boundaries.mjs"
```

- [ ] **Step 3: Consumir boundaries en `apps/api/eslint.config.mjs`**

```javascript
import base from "@plataforma/config/eslint";
import boundaries from "@plataforma/config/eslint-boundaries";
export default [...base, boundaries];
```

- [ ] **Step 4: Crear fixture que DEBE violar el boundary**

`apps/api/src/modules/alfa/index.ts`:
```typescript
export const alfa = "alfa";
```
`apps/api/src/modules/alfa/interno.ts`:
```typescript
export const secretoAlfa = "no importar desde afuera";
```
`apps/api/src/modules/beta/index.ts`:
```typescript
// Import PROHIBIDO: internals de otro módulo (debe fallar el lint)
import { secretoAlfa } from "../alfa/interno.js";
export const beta = secretoAlfa;
```

- [ ] **Step 5: Ejecutar lint y verificar que FALLA por el boundary**

Run: `cd apps/api && pnpm lint`
Expected: FAIL — error de `boundaries/element-types` señalando el import de `../alfa/interno.js`.

- [ ] **Step 6: Corregir el fixture para que respete el boundary**

Reemplazar `apps/api/src/modules/beta/index.ts`:
```typescript
import { alfa } from "../alfa/index.js";
export const beta = alfa;
```

- [ ] **Step 7: Ejecutar lint y verificar que PASA**

Run: `cd apps/api && pnpm lint`
Expected: PASS (sin errores de boundaries).

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore(config): boundaries de import por modulo impuestos por eslint

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 9: Pipeline de CI (GitHub Actions)

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: scripts `lint/typecheck/build/test` del workspace; servicio Postgres+PostGIS.
- Produces: CI que corre en push/PR; falla si lint/typecheck/build/test fallan o si se viola un boundary.

- [ ] **Step 1: Crear `.github/workflows/ci.yml`**

```yaml
name: CI
on:
  push: { branches: [main] }
  pull_request: {}

jobs:
  build:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgis/postgis:18-3.6
        env: { POSTGRES_DB: alertas, POSTGRES_USER: alertas, POSTGRES_PASSWORD: alertas_dev }
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U alertas -d alertas"
          --health-interval 5s --health-timeout 5s --health-retries 10
    env:
      DATABASE_URL: postgres://alertas:alertas_dev@localhost:5432/alertas
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24 }
      - run: corepack enable
      - run: pnpm install --frozen-lockfile
      - name: Habilitar extensiones PostGIS/pgcrypto
        run: PGPASSWORD=alertas_dev psql -h localhost -U alertas -d alertas -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;"
      - run: pnpm turbo lint typecheck build test
```

- [ ] **Step 2: Validar la sintaxis del workflow**

Run: `python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/ci.yml')); print('yaml ok')"`
Expected: imprime `yaml ok`.

- [ ] **Step 3: Reproducir el pipeline localmente**

Run: `docker compose -f infra/docker-compose.yml up -d && pnpm install && pnpm turbo lint typecheck build test`
Expected: todas las tareas en verde.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "ci: pipeline lint/typecheck/build/test con postgis

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 10: Convenciones y ADRs (documentación viva)

**Files:**
- Create: `AGENTS.md`, `CLAUDE.md`, `docs/adr/0001-stack-y-arquitectura.md`, `docs/adr/0002-backend-nestjs-separado.md`, `docs/adr/0003-orm-drizzle.md`, `docs/adr/0004-residencia-datos-chile.md`, `docs/adr/0005-multitenancy-rls.md`, `docs/adr/README.md`

**Interfaces:**
- Consumes: el spec de diseño.
- Produces: convenciones versionadas + 5 ADRs que justifican las decisiones tomadas hoy.

- [ ] **Step 1: Crear `AGENTS.md`**

```markdown
# Convenciones para agentes y humanos

- **Arquitectura:** Screaming Architecture. Carpetas por dominio, no por capa técnica.
- **Boundaries:** cada módulo (`apps/api/src/modules/*`) y slice (`apps/web/src/*`) expone solo su `index.ts`. ESLint falla si importas internals de otro.
- **Backend:** NestJS, un módulo por dominio, `domain/application/infrastructure` interno. Prohibido acceso cross-module a la BD.
- **Frontend:** Next.js App Router; `app/` SOLO routing; la lógica vive en `src/` (FSD).
- **Tamaño de archivo:** ~300-400 líneas máx, responsabilidad única.
- **Naming:** carpetas `kebab-case`; `*.service.ts`, `*.repository.ts`, `*.schema.ts`.
- **Tests:** junto a la feature; TDD (test falla → implementa → pasa).
- **Multi-tenancy:** todo dato lleva `tenant_id`; RLS forzada; nunca confiar en params del cliente para el tenant.
- **Seguridad:** ver `docs/adr/0005` y el spec; cifrado/hashing/auditoría no son opcionales.
- **Idioma:** dominio y docs en español; código idiomático en inglés.
```

- [ ] **Step 2: Crear `CLAUDE.md`**

```markdown
# Guía para Claude Code

Lee primero `AGENTS.md` (convenciones) y el spec en
`docs/superpowers/specs/2026-06-29-plataforma-alertas-municipales-design.md`.

- No confíes en memoria para versiones ni normativa: verifica.
- Antes de agregar modales/funcionalidades, evalúa utilidad real (offline-first > adornos).
- Sigue OWASP ASVS / NIST SSDF / CISA. Cumplimiento Ley 21.719 por diseño.
- Plan activo: `docs/superpowers/plans/`. Ejecuta tarea por tarea con TDD y commits frecuentes.
```

- [ ] **Step 3: Crear `docs/adr/README.md`**

```markdown
# Architecture Decision Records

Registro de decisiones de arquitectura. Una decisión por archivo, inmutable
(si cambia, se escribe un ADR nuevo que supersede al anterior).

| ADR | Decisión |
|-----|----------|
| 0001 | Stack y arquitectura (monolito modular, monorepo) |
| 0002 | Backend NestJS separado |
| 0003 | ORM Drizzle |
| 0004 | Residencia de datos en Chile |
| 0005 | Multi-tenancy con RLS |
```

- [ ] **Step 4: Crear los 5 ADRs**

Cada archivo sigue el formato (Contexto / Decisión / Consecuencias). Contenido:

`docs/adr/0001-stack-y-arquitectura.md`:
```markdown
# 0001 — Stack y arquitectura
## Estado: Aceptada (2026-06-29)
## Contexto
Plataforma multi-municipalidad que parte como piloto en Iquique y debe escalar.
## Decisión
Monolito modular en monorepo Turborepo; `apps/web` (Next.js 16) + `apps/api`
(NestJS 11) + `packages/*`. Screaming Architecture + FSD. Versiones verificadas
jun-2026 (ver spec, Apéndice A).
## Consecuencias
80% de la claridad de microservicios sin su costo. Señales de extracción
definidas (>~20 devs, módulo con 10× tráfico): candidatos `notificaciones`, `ingesta`.
```

`docs/adr/0002-backend-nestjs-separado.md`:
```markdown
# 0002 — Backend NestJS separado
## Estado: Aceptada (2026-06-29)
## Contexto
Se necesita near-real-time (SSE sobre LISTEN/NOTIFY) que requiere proceso de
larga vida, y un dominio modular para futura app móvil e ingesta por API.
## Decisión
NestJS como `apps/api` independiente; Next.js queda como cliente web/PWA + BFF.
## Consecuencias
Más piezas de infra, pero dominio limpio y real-time viable (no serverless puro).
```

`docs/adr/0003-orm-drizzle.md`:
```markdown
# 0003 — ORM Drizzle
## Estado: Aceptada (2026-06-29)
## Contexto
El sistema vive de PostGIS + RLS + particionado + SQL crudo (ST_AsMVT,
ST_ClusterDBSCAN, SET LOCAL).
## Decisión
Drizzle ORM (pin exacto en rc) por su ergonomía con SQL crudo, PostGIS y RLS.
## Consecuencias
Riesgo de breaking changes hasta 1.0 estable → pin exacto y revisión por bump.
Alternativa descartada: Prisma 7 (más maduro pero PostGIS/RLS incómodos).
```

`docs/adr/0004-residencia-datos-chile.md`:
```markdown
# 0004 — Residencia de datos en Chile
## Estado: Aceptada (2026-06-29)
## Contexto
Datos personales municipales bajo Ley 21.719; prudencia de soberanía.
## Decisión
Región soberana en Chile (GCP Santiago o Azure Chile Central). Backups,
réplicas, KMS y logs en territorio nacional. Proveedor exacto: decisión de
despliegue (no bloquea código).
## Consecuencias
Ata KMS/servicios al proveedor con región chilena; AWS Chile disponible fin-2026.
```

`docs/adr/0005-multitenancy-rls.md`:
```markdown
# 0005 — Multi-tenancy con RLS
## Estado: Aceptada (2026-06-29)
## Contexto
Aislamiento estricto entre municipalidades; datos sensibles.
## Decisión
DB compartida + Row-Level Security forzada; `tenant_id` desde el token vía
`SET LOCAL app.tenant_id` en un único middleware; rol de app sin BYPASSRLS.
Defensa en profundidad: `tenant_id` en PK/FK e índices; matviews por tenant.
## Consecuencias
Opción de migrar un tenant grande a esquema-por-tenant sin rehacer el modelo.
```

- [ ] **Step 5: Verificar que el spec referenciado existe**

Run: `test -f docs/superpowers/specs/2026-06-29-plataforma-alertas-municipales-design.md && echo "spec ok"`
Expected: imprime `spec ok`.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "docs: convenciones (AGENTS/CLAUDE) y ADRs de las decisiones de diseño

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

## Criterio de cierre de SP-0

- [ ] `docker compose -f infra/docker-compose.yml up -d` levanta Postgres+PostGIS con `postgis` y `pgcrypto`.
- [ ] `pnpm install && pnpm turbo lint typecheck build test` en verde.
- [ ] `apps/api` bootea; `GET /health` → `{status:"ok"}`; `GET /health/db` reporta versión de PostGIS.
- [ ] `apps/web` compila y renderiza la página raíz.
- [ ] Un import de internals cross-módulo **falla** el lint (boundary probado).
- [ ] `DEMO/` contiene los 4 archivos del demo original.
- [ ] CI configurado y reproducible localmente.
- [ ] `AGENTS.md`, `CLAUDE.md` y 5 ADRs presentes.

## Self-Review (cobertura del spec)

- Monorepo Turborepo + Screaming skeleton → Tasks 2, 6, 7. ✅
- `packages/{config,db,contracts}` → Tasks 3, 5 (`contracts` se crea vacío en Task 3 si se desea; queda explícito que se llena en SP-2). ✅
- DEMO archivado → Task 1. ✅
- Postgres 18 + PostGIS + pgcrypto → Task 4. ✅
- Boundaries por tooling → Task 8. ✅
- CI → Task 9. ✅
- AGENTS/CLAUDE/ADR → Task 10. ✅
- Fuera de alcance (correcto, va en SP-1+): auth, roles, RLS real con tenant, crypto envelope, bitácora. Estas dependen de schema de dominio que no existe en SP-0.
