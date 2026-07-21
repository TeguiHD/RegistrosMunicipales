# ARCHIVO HISTÓRICO — NO EJECUTABLE

## SP-CV Fase 2a — Fundación de API (sesión→tenant, DB app_role, autorización, auditoría)

> **No ejecutar las casillas, snippets ni comandos de este archivo.** Conservan
> el plan original y varias APIs/posturas ya reemplazadas. Para operar el estado
> actual usar `README.md`, `.env.test.example`,
> `packages/db/drizzle/README.md` y los scripts de cada package.
>
> **Estado: implementación completada y endurecida localmente (2026-07-20).** La primera
> vertical quedó en los commits `6dbd486`–`f81d58d`; después se hizo una ola
> adversarial adicional sobre auditoría, autorización global, lifecycle y
> seguridad del entorno de tests. Las métricas finales y el commit de cierre
> se registran al terminar el replay desde una base fresca.
>
> **Correcciones aplicadas al ejecutar:** Better Auth de runtime es `1.6.23`
> (`1.4.21` es solo el CLI); DB vive en `src/shared/db` para respetar Screaming
> Architecture y rechaza conexiones owner/BYPASSRLS al arrancar; sesión usa
> token DI explícito y soporta membresías revocadas/multirrol; autorización
> falla cerrada sin metadata; el evaluador ABAC garantiza que permiso y
> alcance provengan del mismo rol y deberá ser invocado por los handlers
> resource-aware de 2b (el guard global sólo resuelve RBAC); auditoría nueva
> usa hash v2 que liga ID/timestamp, cabeza O(1),
> constraints/trigger anti-fork y una `TenantUnitOfWork`; la historia v1 tiene
> verificador criptográfico previo a la migración; el e2e crea fixtures
> propios, selecciona organización explícitamente y prueba 401/403/200 + RLS.
> La transición v1→v2 requiere ventana de mantenimiento (API detenida), según
> `packages/db/drizzle/README.md`; no es un despliegue rolling.
>
> Las casillas y snippets restantes son sólo registro histórico. Ante una
> diferencia, **el código, los tests y los runbooks actuales son la fuente de
> verdad**; en particular, no reutilizar la DI original, selección del head por
> fecha, fallbacks a `alertas` ni el e2e basado en seed.

> La instrucción histórica para ejecutar este plan tarea por tarea queda
> anulada por el estado anterior.

**Goal:** Construir la plomería de la API de dominio: extracción de sesión→tenant desde better-auth, conexión `app_role` para RLS vía `withTenant`, autorización `deny-by-default` cableada a HTTP, y auditoría append-only persistente — probado end-to-end con un endpoint protegido mínimo. No incluye el CRUD de custodia (eso es el Plan 2b).

**Architecture:** NestJS 11 sobre la plataforma existente (SP-1 + Fase 1 ya en master). Se añaden módulos DDD-ligero bajo `apps/api/src/modules/` (cada uno expone solo su `index.ts`, boundary por ESLint). La sesión verificada de better-auth es la ÚNICA fuente de `tenantId`/`rol`/`userId` — nunca params del cliente. Todo acceso a datos de dominio va por `withTenant(appSql, tenantId, fn)` con el rol `app_role` (NOSUPERUSER, NOBYPASSRLS).

**Tech Stack:** NestJS 11, better-auth runtime `1.6.23` (`@better-auth/cli` `1.4.21`), Drizzle rc.4 + postgres.js, `@plataforma/{db,auth,crypto,contracts}`, Vitest 3 + supertest, pnpm + Turborepo.

## Global Constraints

- **Fuente de verdad del contexto de seguridad = sesión verificada.** `tenantId` = `session.activeOrganizationId`; `rol` = rol del `member` en la org activa; `userId` = `session.userId`. JAMÁS se leen de params/body/headers del cliente. (Doc maestro §4.2.)
- **Acceso a dominio SOLO por `withTenant(appSql, tenantId, fn)`** con `app_role` (`APP_DATABASE_URL`), nunca con el owner (`DATABASE_URL`). El owner queda reservado a better-auth/migraciones.
- **`deny-by-default`:** un rol sin el permiso pedido → **403**; sin sesión → **401**. Verificación server-side, centralizada.
- **Auditoría append-only:** `registrar()` inserta en `bitacora_auditoria` (GRANT solo SELECT/INSERT para `app_role`; trigger anti-mutación de 9002). El head de cadena por tenant se serializa (advisory lock) para no bifurcar el hash-chain ante inserts concurrentes.
- **Boundaries (ESLint `boundaries/entry-point`):** cada módulo bajo `apps/api/src/modules/*` expone solo su `index.ts`; estructura interna `domain/application/infrastructure` cuando aplique. Imports ESM con extensión `.js` (NodeNext).
- **body-parser:** el global sigue **apagado** (better-auth parsea su propio body). Se monta `express.json()` selectivo que EXCLUYE `/api/auth`.
- **fail-fast de runtime:** `NODE_ENV` debe ser exactamente
  `development|test|production`; los fallbacks sólo existen en
  `development/test`, producción exige HTTPS y PostgreSQL
  `sslmode=verify-full`.
- **Versión better-auth:** `apps/api` y `packages/auth` resuelven `1.6.23`; `1.4.21` corresponde únicamente a `@better-auth/cli`. Cada tarea que use `auth.api.*` debe verificar la firma real contra el paquete resuelto por el consumidor.
- **Commits:** conventional (`feat(api)`, `test(api)`) con trailer `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.
- **Rama:** `sp-cv-2-api-custodia` (ya creada desde master `fca6dc1`).

**Entorno de ejecución (dev):** Postgres en contenedor Podman
`alertas-postgres` (127.0.0.1:5432). La aplicación de desarrollo usa
`alertas`; los tests con escritura usan exclusivamente `alertas_test` mediante
`.env.test.example`, y una barrera fail-closed valida todos los destinos antes
de Vitest. `psql` no está en PATH: usar `podman exec -i alertas-postgres psql
-U alertas -d <base> ...` para SQL manual.

---

## File Structure

**`apps/api/`**

- `package.json` — añadir deps `@plataforma/crypto`, `@plataforma/contracts`, `postgres` (modificar).
- `src/shared/env.ts` — helper `envODevFallback` (fail-fast en prod). Test junto.
- `src/shared/db/` — `db.module.ts`, `db.tokens.ts` (token `APP_SQL`), `index.ts`. Infraestructura transversal: pool singleton `app_role`, validación fail-closed del rol y cierre en `onModuleDestroy`.
- `src/modules/identidad/` (extender) — `sesion.guard.ts`, `sesion-actual.decorator.ts`, `tipos-sesion.ts`, `index.ts` (exponer guard + decorator + tipo).
- `src/modules/autorizacion/` (extender) — `autorizacion.module.ts`, `permiso.guard.ts` + `requiere-permiso.decorator.ts`, `index.ts`. (El `autorizacion.service.ts` ya existe.)
- `src/modules/auditoria/` (extender) — `auditoria.module.ts`, `auditoria.repository.ts` (persistencia), `registrar` en el service, `index.ts`.
- `src/modules/custodia/` — `custodia.controller.ts` (solo endpoint ping protegido en 2a), `custodia.module.ts`, `index.ts`.
- `src/main.ts` — body-parser selectivo (modificar).
- `src/app.module.ts` — importar los módulos nuevos (modificar).
- `test/fundacion-api.e2e.spec.ts` — e2e de la cadena completa (sign-in → cookie → 401/403/200 + fila de auditoría).

**`packages/auth/`**

- `src/permissions.ts` — añadir statement `custodia` + permisos por rol (modificar).

---

## Task 1: Helper de env + provider de BD `app_role` (DbModule)

**Files:**

- Modify: `apps/api/package.json`
- Create: `apps/api/src/shared/env.ts`
- Test: `apps/api/src/shared/env.spec.ts`
- Create: `apps/api/src/shared/db/db.tokens.ts`
- Create: `apps/api/src/shared/db/db.module.ts`
- Create: `apps/api/src/shared/db/index.ts`
- Test: `apps/api/src/shared/db/db.module.spec.ts`

**Interfaces:**

- Produces:
  - `envODevFallback(nombre: string, valorDev: string): string`
  - `APP_SQL` (injection token) → provee `Sql` (postgres.js) conectado con `APP_DATABASE_URL` (rol `app_role`).
  - `DbModule` (exporta `APP_SQL`).

- [ ] **Step 1: Añadir dependencias al api**

Editar `apps/api/package.json`, sección `dependencies`, añadir:

```json
    "@plataforma/contracts": "workspace:*",
    "@plataforma/crypto": "workspace:*",
    "postgres": "^3.4.0"
```

(Mantener las existentes: `@plataforma/db`, `@plataforma/auth`, `better-auth`, `@nestjs/*`, `reflect-metadata`, `rxjs`.)

Run: `pnpm install`
Expected: instala sin errores; `@plataforma/crypto` y `@plataforma/contracts` quedan enlazados como workspace.

- [ ] **Step 2: Test del helper de env (falla)**

Crear `apps/api/src/shared/env.spec.ts`:

```typescript
import { describe, it, expect, afterEach } from "vitest";
import { envODevFallback } from "./env.js";

const ORIG = { ...process.env };
afterEach(() => {
  process.env = { ...ORIG };
});

describe("envODevFallback", () => {
  it("devuelve el valor de entorno si existe", () => {
    process.env["FOO_X"] = "real";
    expect(envODevFallback("FOO_X", "dev")).toBe("real");
  });
  it("devuelve el fallback dev si falta y no es producción", () => {
    delete process.env["FOO_X"];
    process.env["NODE_ENV"] = "test";
    expect(envODevFallback("FOO_X", "dev")).toBe("dev");
  });
  it("lanza si falta en producción", () => {
    delete process.env["FOO_X"];
    process.env["NODE_ENV"] = "production";
    expect(() => envODevFallback("FOO_X", "dev")).toThrow(/FOO_X/);
  });
});
```

- [ ] **Step 3: Correr para verlo fallar**

Run: `pnpm --filter @plataforma/api exec vitest run src/shared/env.spec.ts`
Expected: FAIL — `Cannot find module './env.js'`.

- [ ] **Step 4: Implementar `env.ts`**

Crear `apps/api/src/shared/env.ts` (mismo comportamiento que el helper privado de `@plataforma/auth`, que no se puede importar por ser interno del package):

```typescript
/**
 * Devuelve process.env[nombre]; si falta y NODE_ENV==="production" LANZA
 * (fail-fast de secretos); en cualquier otro entorno devuelve valorDev.
 */
export function envODevFallback(nombre: string, valorDev: string): string {
  const v = process.env[nombre];
  if (v !== undefined && v !== "") return v;
  if (process.env["NODE_ENV"] === "production") {
    throw new Error(`${nombre} es obligatoria en producción`);
  }
  return valorDev;
}
```

- [ ] **Step 5: Correr para verlo pasar**

Run: `pnpm --filter @plataforma/api exec vitest run src/shared/env.spec.ts`
Expected: PASS (3/3).

- [ ] **Step 6: Definir el token y el módulo de BD**

Crear `apps/api/src/modules/db/db.tokens.ts`:

```typescript
export const APP_SQL = Symbol("APP_SQL");
```

Crear `apps/api/src/modules/db/db.module.ts`:

```typescript
import { Module, type OnModuleDestroy, Inject } from "@nestjs/common";
import { createDbClient } from "@plataforma/db";
import type { Sql } from "postgres";
import { envODevFallback } from "../../shared/env.js";
import { APP_SQL } from "./db.tokens.js";

const DEV_APP_URL = "postgres://app_role:app_dev@localhost:5432/alertas";

// Provider singleton del pool app_role (NOSUPERUSER, NOBYPASSRLS): la conexión
// que hace efectivo el RLS vía withTenant. NUNCA usar el owner (DATABASE_URL) aquí.
@Module({
  providers: [
    {
      provide: APP_SQL,
      useFactory: (): Sql =>
        createDbClient(envODevFallback("APP_DATABASE_URL", DEV_APP_URL)).sql,
    },
  ],
  exports: [APP_SQL],
})
export class DbModule implements OnModuleDestroy {
  constructor(@Inject(APP_SQL) private readonly sql: Sql) {}
  async onModuleDestroy(): Promise<void> {
    await this.sql.end();
  }
}

export { APP_SQL } from "./db.tokens.js";
```

Crear `apps/api/src/modules/db/index.ts`:

```typescript
export { DbModule, APP_SQL } from "./db.module.js";
```

- [ ] **Step 7: Test de integración del provider (falla → pasa)**

Crear `apps/api/src/modules/db/db.module.spec.ts`:

```typescript
import { describe, it, expect, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import type { Sql } from "postgres";
import { withTenant } from "@plataforma/db";
import { DbModule, APP_SQL } from "./index.js";

let sql: Sql;
let moduleRef: Awaited<
  ReturnType<ReturnType<typeof Test.createTestingModule>["compile"]>
>;

afterAll(async () => {
  await moduleRef?.close();
});

describe("DbModule (app_role)", () => {
  it("provee un pool app_role donde withTenant aísla por tenant", async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
    }).compile();
    sql = moduleRef.get<Sql>(APP_SQL);
    const T = "tenant-dbmod";
    await withTenant(sql, T, async (tx) => {
      await tx`INSERT INTO marca (tenant_id, nombre) VALUES (${T}, 'ZZ-DBMOD')`;
    });
    const rows = await withTenant(
      sql,
      T,
      async (tx) => tx`SELECT nombre FROM marca WHERE nombre = 'ZZ-DBMOD'`,
    );
    expect(rows.length).toBe(1);
    // sin contexto de tenant, RLS oculta la fila (prueba que es app_role, no owner)
    const sinCtx =
      await sql`SELECT nombre FROM marca WHERE nombre = 'ZZ-DBMOD'`;
    expect(sinCtx.length).toBe(0);
    await withTenant(sql, T, async (tx) => {
      await tx`DELETE FROM marca WHERE nombre = 'ZZ-DBMOD'`;
    });
  });
});
```

Run (asegura la BD arriba): `pnpm --filter @plataforma/api exec vitest run src/shared/db/db.module.spec.ts`
Expected: primero FAIL (módulo inexistente), luego PASS tras Steps 6. El caso `sinCtx.length===0` confirma que el pool es `app_role` (el owner vería la fila).

- [ ] **Step 8: Commit**

```bash
git add apps/api/package.json apps/api/src/shared/env.ts apps/api/src/shared/env.spec.ts apps/api/src/shared/db/ pnpm-lock.yaml
git commit -m "$(cat <<'EOF'
feat(api): provider DB app_role (DbModule) + helper env fail-fast (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 2: Guard de sesión + decorator `@SesionActual()`

**Files:**

- Create: `apps/api/src/modules/identidad/tipos-sesion.ts`
- Create: `apps/api/src/modules/identidad/sesion.guard.ts`
- Create: `apps/api/src/modules/identidad/sesion-actual.decorator.ts`
- Modify: `apps/api/src/modules/identidad/index.ts`
- Test: `apps/api/src/modules/identidad/sesion.guard.spec.ts`

**Interfaces:**

- Consumes: `auth` de `@plataforma/auth`.
- Produces:
  - `interface SesionActual { userId: string; tenantId: string; rol: string }`
  - `SesionGuard` (implements `CanActivate`): pone `req.sesion: SesionActual` o lanza `UnauthorizedException` (401) si no hay sesión / sin org activa.
  - `@SesionActual()` (param decorator) → `SesionActual`.

- [ ] **Step 1: Verificar la API real de better-auth instalada**

Run:

```bash
BA=$(cd apps/api && node -e "console.log(require.resolve('better-auth/package.json'))")
grep -rn "getSession\|getActiveMember\|fromNodeHeaders" "$(dirname "$BA")/dist/integrations/node.d.mts" 2>/dev/null | head
```

Expected: confirma que `fromNodeHeaders` se importa de `better-auth/node` y que `auth.api.getSession({ headers })` y `auth.api.getActiveMember({ headers })` existen. Anota en el reporte la forma EXACTA del retorno (`getSession` → `{ session, user } | null`; `session.activeOrganizationId`; `getActiveMember` → objeto con `.role`). La implementación verificada usa runtime `1.6.23`.

- [ ] **Step 2: Definir el tipo de sesión**

Crear `apps/api/src/modules/identidad/tipos-sesion.ts`:

```typescript
export interface SesionActual {
  userId: string;
  tenantId: string; // = session.activeOrganizationId
  rol: string; // = member.role en la org activa
}
```

- [ ] **Step 3: Test del guard (falla)**

Crear `apps/api/src/modules/identidad/sesion.guard.spec.ts` — testea la LÓGICA de mapeo con un `auth` inyectado de prueba (evita depender de la red):

```typescript
import { describe, it, expect } from "vitest";
import { UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { SesionGuard } from "./sesion.guard.js";

function ctx(req: unknown): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

const authOk = {
  api: {
    getSession: async () => ({
      session: { userId: "u1", activeOrganizationId: "org1" },
      user: { id: "u1" },
    }),
    getActiveMember: async () => ({ role: "digitador" }),
  },
};
const authSinSesion = {
  api: { getSession: async () => null, getActiveMember: async () => null },
};

describe("SesionGuard", () => {
  it("puebla req.sesion desde la sesión verificada", async () => {
    const req: Record<string, unknown> = { headers: {} };
    const guard = new SesionGuard(authOk as never);
    await expect(guard.canActivate(ctx(req))).resolves.toBe(true);
    expect(req["sesion"]).toEqual({
      userId: "u1",
      tenantId: "org1",
      rol: "digitador",
    });
  });
  it("lanza 401 si no hay sesión", async () => {
    const guard = new SesionGuard(authSinSesion as never);
    await expect(
      guard.canActivate(ctx({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it("lanza 401 si la sesión no tiene organización activa", async () => {
    const authSinOrg = {
      api: {
        getSession: async () => ({
          session: { userId: "u1", activeOrganizationId: null },
          user: {},
        }),
        getActiveMember: async () => null,
      },
    };
    const guard = new SesionGuard(authSinOrg as never);
    await expect(
      guard.canActivate(ctx({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
```

- [ ] **Step 4: Implementar el guard**

Crear `apps/api/src/modules/identidad/sesion.guard.ts` (adaptar nombres exactos según Step 1).
La implementación final inyecta un token explícito `SESSION_AUTH_API`; no usa
un parámetro con valor por defecto, porque Nest intentaría resolver el tipo
inferido como dependencia:

```typescript
import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import { SESSION_AUTH_API, type SessionAuthApi } from "./sesion-auth.token.js";
import type { SesionActual } from "./tipos-sesion.js";

@Injectable()
export class SesionGuard implements CanActivate {
  constructor(
    @Inject(SESSION_AUTH_API)
    private readonly authApi: SessionAuthApi,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, unknown>;
      sesion?: SesionActual;
    }>();
    const headers = fromNodeHeaders(req.headers as never);
    const res = await this.authApi.getSession({ headers });
    const tenantId = res?.session?.activeOrganizationId ?? null;
    if (!res?.session || !tenantId) {
      throw new UnauthorizedException(
        "Sesión inválida o sin organización activa",
      );
    }
    const miembro = await this.authApi.getActiveMember({ headers });
    const rol = (miembro as { role?: string } | null)?.role;
    if (
      !miembro ||
      miembro.organizationId !== tenantId ||
      miembro.userId !== res.session.userId ||
      !rol
    ) {
      throw new UnauthorizedException(
        "Sin membresía válida en la organización activa",
      );
    }
    req.sesion = { userId: res.session.userId, tenantId, rol };
    return true;
  }
}
```

- [ ] **Step 5: Correr el test del guard**

Run: `pnpm --filter @plataforma/api exec vitest run src/modules/identidad/sesion.guard.spec.ts`
Expected: PASS (3/3).

- [ ] **Step 6: Implementar el decorator param**

Crear `apps/api/src/modules/identidad/sesion-actual.decorator.ts`:

```typescript
import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { SesionActual as TSesionActual } from "./tipos-sesion.js";

export const SesionActual = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TSesionActual => {
    const req = ctx.switchToHttp().getRequest<{ sesion: TSesionActual }>();
    return req.sesion;
  },
);
```

- [ ] **Step 7: Exponer en el index del módulo**

Editar `apps/api/src/modules/identidad/index.ts` — añadir (sin quitar lo existente):

```typescript
export { SesionGuard } from "./sesion.guard.js";
export { SesionActual } from "./sesion-actual.decorator.js";
export type { SesionActual as TipoSesionActual } from "./tipos-sesion.js";
```

- [ ] **Step 8: Verificar typecheck del paquete**

Run: `pnpm --filter @plataforma/api run typecheck`
Expected: sin errores.

- [ ] **Step 9: Commit**

```bash
git add apps/api/src/modules/identidad/
git commit -m "$(cat <<'EOF'
feat(api): guard de sesion->tenant + decorator @SesionActual (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 3: Statement `custodia` + AutorizacionModule + guard de permiso

**Files:**

- Modify: `packages/auth/src/permissions.ts`
- Test: `packages/auth/src/permissions.spec.ts` (crear si no existe)
- Create: `apps/api/src/modules/autorizacion/requiere-permiso.decorator.ts`
- Create: `apps/api/src/modules/autorizacion/permiso.guard.ts`
- Create: `apps/api/src/modules/autorizacion/autorizacion.module.ts`
- Modify: `apps/api/src/modules/autorizacion/index.ts`
- Test: `apps/api/src/modules/autorizacion/permiso.guard.spec.ts`

**Interfaces:**

- Consumes: `AutorizacionService.puede(rol, permiso)` (ya existe), `SesionActual` (Task 2).
- Produces:
  - En `@plataforma/auth`: statement `custodia: ["crear","leer","actualizar","cambiar_estado","registrar_pago","registrar_entrega","gestionar_catalogo"]` + asignación a roles.
  - `@RequierePermiso(recurso, accion)` (metadata decorator).
  - `PermisoGuard` (implements `CanActivate`): lee la metadata + `req.sesion.rol`, llama `AutorizacionService.puede`; 403 si no cumple. (Asume que `SesionGuard` ya corrió.)
  - `AutorizacionModule` (provee `AutorizacionService` + `PermisoGuard`, exporta ambos).

- [ ] **Step 1: Añadir el statement `custodia` y permisos por rol (test primero)**

Crear/editar `packages/auth/src/permissions.spec.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { roles, statements } from "./permissions.js";

describe("permisos de custodia", () => {
  it("el statement custodia existe con sus acciones", () => {
    expect(statements.custodia).toContain("crear");
    expect(statements.custodia).toContain("cambiar_estado");
  });
  it("digitador puede crear custodia", () => {
    expect(roles.digitador.authorize({ custodia: ["crear"] }).success).toBe(
      true,
    );
  });
  it("consulta NO puede crear custodia (solo leer)", () => {
    expect(roles.consulta.authorize({ custodia: ["crear"] }).success).toBe(
      false,
    );
    expect(roles.consulta.authorize({ custodia: ["leer"] }).success).toBe(true);
  });
});
```

Run: `pnpm --filter @plataforma/auth exec vitest run src/permissions.spec.ts`
Expected: FAIL (statement/permiso inexistentes).

- [ ] **Step 2: Implementar el statement y los permisos**

Editar `packages/auth/src/permissions.ts`: añadir a `statements` (antes de `createAccessControl`):

```typescript
  custodia: ["crear", "leer", "actualizar", "cambiar_estado", "registrar_pago", "registrar_entrega", "gestionar_catalogo"],
```

Y añadir permisos de `custodia` a los roles existentes (dentro de cada `ac.newRole({...})`), con este criterio:

- `super_admin`, `supervisor`: todas las acciones de `custodia`.
- `admin_municipal`: `["leer","gestionar_catalogo"]` (mínimo privilegio según el spec canónico).
- `operador`: `["leer","cambiar_estado"]`.
- `digitador`: `["crear","leer","actualizar"]`.
- `funcionario_terreno`: `["crear","leer","cambiar_estado"]`.
- `jefe_departamento`, `dpo`, `consulta`: `["leer"]`.
- `integracion`: `["crear","leer"]`.

(Respeta la estructura existente de cada `newRole`; solo agrega la clave `custodia`.)

Run: `pnpm --filter @plataforma/auth exec vitest run src/permissions.spec.ts`
Expected: PASS (3/3).

- [ ] **Step 3: Decorator de metadata `@RequierePermiso`**

Crear `apps/api/src/modules/autorizacion/requiere-permiso.decorator.ts`:

```typescript
import { SetMetadata } from "@nestjs/common";

export const PERMISO_KEY = "permiso_requerido";
export interface PermisoRequerido {
  recurso: string;
  accion: string;
}
export const RequierePermiso = (recurso: string, accion: string) =>
  SetMetadata(PERMISO_KEY, { recurso, accion } satisfies PermisoRequerido);
```

- [ ] **Step 4: Test del guard de permiso (falla)**

Crear `apps/api/src/modules/autorizacion/permiso.guard.spec.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { ForbiddenException, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AutorizacionService } from "./autorizacion.service.js";
import { PermisoGuard } from "./permiso.guard.js";
import { RequierePermiso, PERMISO_KEY } from "./requiere-permiso.decorator.js";

function ctx(req: unknown, permiso: unknown): ExecutionContext {
  const handler = () => undefined;
  Reflect.defineMetadata(PERMISO_KEY, permiso, handler);
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => handler,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

const guard = new PermisoGuard(new Reflector(), new AutorizacionService());

describe("PermisoGuard", () => {
  it("permite cuando el rol tiene el permiso", async () => {
    const c = ctx(
      { sesion: { rol: "digitador" } },
      { recurso: "custodia", accion: "crear" },
    );
    expect(await guard.canActivate(c)).toBe(true);
  });
  it("lanza 403 cuando el rol no tiene el permiso", async () => {
    const c = ctx(
      { sesion: { rol: "consulta" } },
      { recurso: "custodia", accion: "crear" },
    );
    await expect(guard.canActivate(c)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it("deniega si un endpoint protegido no declara permiso", async () => {
    const c = ctx({ sesion: { rol: "consulta" } }, undefined);
    await expect(guard.canActivate(c)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
```

Nota: `RequierePermiso` se importa para asegurar el mismo `PERMISO_KEY`; el test define la metadata directamente sobre el handler simulado.

- [ ] **Step 5: Implementar el guard de permiso**

Crear `apps/api/src/modules/autorizacion/permiso.guard.ts`:

```typescript
import {
  Injectable,
  ForbiddenException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AutorizacionService, type RolNombre } from "./autorizacion.service.js";
import {
  PERMISO_KEY,
  type PermisoRequerido,
} from "./requiere-permiso.decorator.js";

@Injectable()
export class PermisoGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly autz: AutorizacionService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context
      .switchToHttp()
      .getRequest<{ sesion?: { rol: string } }>();
    const permiso = this.reflector.getAllAndOverride<
      PermisoRequerido | undefined
    >(PERMISO_KEY, [context.getHandler(), context.getClass()]);
    if (!permiso) {
      throw new ForbiddenException(
        "El endpoint protegido no declara un permiso",
      );
    }
    const rol = req.sesion?.rol;
    if (!rol) throw new ForbiddenException("Sin rol en el contexto de sesión");
    const ok = this.autz.puede(rol as RolNombre, {
      [permiso.recurso]: [permiso.accion],
    });
    if (!ok)
      throw new ForbiddenException(
        `Rol '${rol}' no puede ${permiso.accion} sobre ${permiso.recurso}`,
      );
    return true;
  }
}
```

- [ ] **Step 6: Módulo de autorización**

Crear `apps/api/src/modules/autorizacion/autorizacion.module.ts`:

```typescript
import { Module } from "@nestjs/common";
import { AutorizacionService } from "./autorizacion.service.js";
import { PermisoGuard } from "./permiso.guard.js";

@Module({
  providers: [AutorizacionService, PermisoGuard],
  exports: [AutorizacionService, PermisoGuard],
})
export class AutorizacionModule {}
```

Editar `apps/api/src/modules/autorizacion/index.ts` — añadir:

```typescript
export { AutorizacionModule } from "./autorizacion.module.js";
export { PermisoGuard } from "./permiso.guard.js";
export { RequierePermiso } from "./requiere-permiso.decorator.js";
```

(Mantener el export existente de `AutorizacionService` y `RolNombre`.)

- [ ] **Step 7: Correr los tests**

Run:

```bash
pnpm --filter @plataforma/auth exec vitest run src/permissions.spec.ts
pnpm --filter @plataforma/api exec vitest run src/modules/autorizacion/permiso.guard.spec.ts
```

Expected: ambos PASS.

- [ ] **Step 8: Commit**

```bash
git add packages/auth/src/permissions.ts packages/auth/src/permissions.spec.ts apps/api/src/modules/autorizacion/
git commit -m "$(cat <<'EOF'
feat(api,auth): statement custodia + PermisoGuard deny-by-default (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 4: Persistencia de auditoría — `AuditoriaService.registrar()` + AuditoriaModule

> **Registro histórico, no receta vigente.** Los pasos/snippets de esta tarea
> describen la primera implementación v1 y fueron reemplazados por hash v2,
> `auditoria_cadena_cabeza`, constraints/triggers de `9008` y
> `TenantUnitOfWork`. No copiar el `ORDER BY created_at`, la búsqueda de leaf ni
> el INSERT sin `id/hash_version/created_at`; consultar el código actual y el
> runbook de migraciones.

**Files:**

- Modify: `apps/api/src/modules/auditoria/auditoria.service.ts`
- Create: `apps/api/src/modules/auditoria/auditoria.module.ts`
- Modify: `apps/api/src/modules/auditoria/index.ts`
- Test: `apps/api/src/modules/auditoria/auditoria.registrar.spec.ts`

**Interfaces:**

- Consumes: `APP_SQL` (Task 1), `withTenant` (`@plataforma/db`), `calcularHash` (ya existe).
- Produces:
  - `AuditoriaService.registrar(entrada: EntradaAuditoria & { tenantId: string; actorId: string }): Promise<{ hash: string }>` — inserta append-only en `bitacora_auditoria`, encadenando el hash con serialización del head por tenant (advisory lock).
  - `AuditoriaModule` (importa `DbModule`, provee/exporta `AuditoriaService`).

- [ ] **Step 1: Test de registrar (falla)**

Crear `apps/api/src/modules/auditoria/auditoria.registrar.spec.ts`:

```typescript
import { describe, it, expect, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import { AuditoriaModule } from "./auditoria.module.js";
import { AuditoriaService } from "./auditoria.service.js";

let moduleRef: Awaited<
  ReturnType<ReturnType<typeof Test.createTestingModule>["compile"]>
>;
afterAll(async () => {
  await moduleRef?.close();
});

const T = "tenant-audit-reg";

describe("AuditoriaService.registrar (persistencia + cadena)", () => {
  it("encadena hashes: prev_hash del 2º = hash del 1º", async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AuditoriaModule],
    }).compile();
    const svc = moduleRef.get(AuditoriaService);
    const r1 = await svc.registrar({
      tenantId: T,
      actorId: "u1",
      accion: "crear",
      recurso: "custodia:1",
    });
    const r2 = await svc.registrar({
      tenantId: T,
      actorId: "u1",
      accion: "actualizar",
      recurso: "custodia:1",
    });
    expect(r1.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(r2.hash).not.toBe(r1.hash);
    // verificar la cadena leyendo por app_role bajo el tenant
    const sql = (svc as unknown as { sql: import("postgres").Sql }).sql;
    const { withTenant } = await import("@plataforma/db");
    const filas = await withTenant(
      sql,
      T,
      async (tx) =>
        tx`SELECT prev_hash, hash FROM bitacora_auditoria WHERE tenant_id = ${T} ORDER BY created_at ASC`,
    );
    const ult = filas[filas.length - 1];
    const penult = filas[filas.length - 2];
    expect(ult?.prev_hash).toBe(penult?.hash);
  });
});
```

- [ ] **Step 2: Correr para verlo fallar**

Run: `pnpm --filter @plataforma/api exec vitest run src/modules/auditoria/auditoria.registrar.spec.ts`
Expected: FAIL (`AuditoriaModule`/`registrar` inexistentes).

- [ ] **Step 3: Implementar `registrar()` en el service**

Editar `apps/api/src/modules/auditoria/auditoria.service.ts`: inyectar el pool y añadir `registrar()` (mantener `calcularHash` y `EntradaAuditoria`):

```typescript
import { Inject, Injectable } from "@nestjs/common";
import type { Sql } from "postgres";
import { withTenant } from "@plataforma/db";
import { APP_SQL } from "../../shared/db/index.js";
// ... (imports existentes: createHash, EntradaAuditoria)

@Injectable()
export class AuditoriaService {
  constructor(@Inject(APP_SQL) private readonly sql: Sql) {}

  // calcularHash(...) — se mantiene igual

  /**
   * Inserta una entrada append-only encadenada. tenantId/actorId SIEMPRE de la
   * sesión verificada. Serializa el head de cadena por tenant con advisory lock
   * para que inserts concurrentes no bifurquen el hash-chain.
   */
  async registrar(
    entrada: EntradaAuditoria & { tenantId: string; actorId: string },
  ): Promise<{ hash: string }> {
    return withTenant(this.sql, entrada.tenantId, async (tx) => {
      // El protocolo final verifica READ COMMITTED, usa una clave namespaced
      // de 64 bits y busca el único leaf por enlaces hash (no por timestamps).
      await tx`
        SELECT pg_advisory_xact_lock(
          hashtextextended(${"auditoria:" + entrada.tenantId}, 0::bigint)
        )`;
      const hojas = await tx`
        SELECT evento.hash
        FROM bitacora_auditoria AS evento
        WHERE evento.tenant_id = ${entrada.tenantId}
          AND NOT EXISTS (
            SELECT 1 FROM bitacora_auditoria AS siguiente
            WHERE siguiente.tenant_id = evento.tenant_id
              AND siguiente.prev_hash = evento.hash
          )
        LIMIT 2`;
      if (hojas.length > 1) {
        throw new Error("cadena de auditoría corrupta: más de un leaf");
      }
      const prevHash = (hojas[0]?.["hash"] as string | undefined) ?? null;
      const hash = this.calcularHash(prevHash, entrada);
      await tx`
        INSERT INTO bitacora_auditoria (tenant_id, actor_id, accion, recurso, datos, prev_hash, hash)
        VALUES (${entrada.tenantId}, ${entrada.actorId}, ${entrada.accion}, ${entrada.recurso},
                ${entrada.datos ? tx.json(entrada.datos as object) : null}, ${prevHash}, ${hash})`;
      return { hash };
    });
  }
}
```

(Verificar el helper JSON de postgres.js: es `tx.json(obj)`; si la versión difiere, usar `sql.json`. `datos` es `jsonb`.)

- [ ] **Step 4: Módulo de auditoría**

Crear `apps/api/src/modules/auditoria/auditoria.module.ts`:

```typescript
import { Module } from "@nestjs/common";
import { DbModule } from "../db/index.js";
import { AuditoriaService } from "./auditoria.service.js";

@Module({
  imports: [DbModule],
  providers: [AuditoriaService],
  exports: [AuditoriaService],
})
export class AuditoriaModule {}
```

Editar `apps/api/src/modules/auditoria/index.ts` — añadir `export { AuditoriaModule } from "./auditoria.module.js";` (mantener exports existentes).

- [ ] **Step 5: Correr el test (BD arriba)**

Run: `pnpm --filter @plataforma/api exec vitest run src/modules/auditoria/auditoria.registrar.spec.ts`
Expected: PASS. La cadena `prev_hash(n) == hash(n-1)` demuestra el encadenado.

- [ ] **Step 6: Ajustar el spec unitario existente si rompe**

El `auditoria.service.spec.ts` existente instancia `new AuditoriaService()` sin argumentos; ahora el constructor exige `APP_SQL`. Actualiza ese spec para pasar un stub: `new AuditoriaService(undefined as never)` (solo prueba `calcularHash`, que no usa `this.sql`).

Run: `pnpm --filter @plataforma/api exec vitest run src/modules/auditoria/auditoria.service.spec.ts`
Expected: PASS (2/2, sin tocar la BD).

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/modules/auditoria/
git commit -m "$(cat <<'EOF'
feat(api): AuditoriaService.registrar() append-only con cadena serializada (TDD)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 5: Body-parser selectivo + CustodiaModule (endpoint protegido) + e2e de la cadena

**Files:**

- Modify: `apps/api/src/main.ts`
- Create: `apps/api/src/modules/custodia/custodia.controller.ts`
- Create: `apps/api/src/modules/custodia/custodia.module.ts`
- Create: `apps/api/src/modules/custodia/index.ts`
- Modify: `apps/api/src/app.module.ts`
- Test: `apps/api/test/fundacion-api.e2e.spec.ts`

**Interfaces:**

- Consumes: `SesionGuard` (Task 2), `PermisoGuard`+`RequierePermiso` (Task 3), `AuditoriaService` (Task 4), `SesionActual` decorator/tipo, `AutorizacionModule`, `AuditoriaModule`.
- Produces: `CustodiaModule` con `GET /custodia/ping` protegido (requiere sesión + `custodia:leer`), que registra una entrada de auditoría y devuelve `{ tenantId, rol }`.

- [ ] **Step 1: Body-parser selectivo en main.ts**

Editar `apps/api/src/main.ts`: mantener `bodyParser: false`, y montar `express.json()` para todo EXCEPTO `/api/auth` (better-auth parsea su propio body):

```typescript
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import express from "express";
import { AppModule } from "./app.module.js";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  // JSON body para rutas de dominio; /api/auth queda intacto para toNodeHandler.
  app.use(
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (req.path.startsWith("/api/auth")) return next();
      return express.json()(req, res, next);
    },
  );
  await app.listen(process.env["PORT"] ?? 3001);
}
void bootstrap();
```

(NestJS 11 usa Express; `express` ya es dep transitiva de `@nestjs/platform-express` — si el import falla, añade `express` a `dependencies` del api. Verifícalo.)

- [ ] **Step 2: Controller ping protegido**

Crear `apps/api/src/modules/custodia/custodia.controller.ts`:

```typescript
import { Controller, Get, UseGuards } from "@nestjs/common";
import {
  SesionGuard,
  SesionActual,
  type TipoSesionActual,
} from "../identidad/index.js";
import { PermisoGuard, RequierePermiso } from "../autorizacion/index.js";
import { AuditoriaService } from "../auditoria/index.js";

@Controller("custodia")
@UseGuards(SesionGuard, PermisoGuard) // orden: primero sesión (puebla req.sesion), luego permiso
export class CustodiaController {
  constructor(private readonly auditoria: AuditoriaService) {}

  @Get("ping")
  @RequierePermiso("custodia", "leer")
  async ping(
    @SesionActual() sesion: TipoSesionActual,
  ): Promise<{ tenantId: string; rol: string }> {
    await this.auditoria.registrar({
      tenantId: sesion.tenantId,
      actorId: sesion.userId,
      accion: "ping",
      recurso: "custodia",
    });
    return { tenantId: sesion.tenantId, rol: sesion.rol };
  }
}
```

- [ ] **Step 3: Módulo custodia + registro en AppModule**

Crear `apps/api/src/modules/custodia/custodia.module.ts`:

```typescript
import { Module } from "@nestjs/common";
import { AutorizacionModule } from "../autorizacion/index.js";
import { AuditoriaModule } from "../auditoria/index.js";
import { CustodiaController } from "./custodia.controller.js";

@Module({
  imports: [AutorizacionModule, AuditoriaModule],
  controllers: [CustodiaController],
})
export class CustodiaModule {}
```

Crear `apps/api/src/modules/custodia/index.ts`:

```typescript
export { CustodiaModule } from "./custodia.module.js";
```

Editar `apps/api/src/app.module.ts`:

```typescript
import { Module } from "@nestjs/common";
import { SaludModule } from "./modules/salud/index.js";
import { IdentidadModule } from "./modules/identidad/index.js";
import { CustodiaModule } from "./modules/custodia/index.js";

@Module({ imports: [SaludModule, IdentidadModule, CustodiaModule] })
export class AppModule {}
```

(`SesionGuard` no necesita estar en providers porque instancia `auth` por defecto; pero como lo usa `@UseGuards`, Nest debe poder resolverlo. Si Nest exige proveerlo, añade `SesionGuard` a `providers` del `CustodiaModule`. Verifícalo al correr el e2e; ajusta según el error de DI.)

- [ ] **Step 4: e2e de la cadena completa (falla)**

Crear `apps/api/test/fundacion-api.e2e.spec.ts` — sign-in real, captura de
cookie y verificación 401/403/200 + fila de auditoría.
La versión final es autocontenida: crea usuarios/organizaciones/membresías
únicos, comprueba que sign-in parte sin organización activa, llama
`/api/auth/organization/set-active`, y lee auditoría únicamente mediante
`APP_SQL` + `withTenant`. El siguiente bloque queda como bosquejo histórico y
no debe reutilizar el seed ni una conexión owner para verificar dominio:

```typescript
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { INestApplication } from "@nestjs/common";
import express from "express";
import { AppModule } from "../src/app.module.js";
import { createDbClient } from "@plataforma/db";

let app: INestApplication;
const OWNER =
  process.env["DATABASE_URL"] ??
  "postgres://alertas:alertas_dev@localhost:5432/alertas";

beforeAll(async () => {
  const mod = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = mod.createNestApplication({ bodyParser: false });
  app.use(
    (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (req.path.startsWith("/api/auth")) return next();
      return express.json()(req, res, next);
    },
  );
  await app.init();
});
afterAll(async () => {
  await app?.close();
});

describe("fundación API (sesión→tenant→autz→auditoría)", () => {
  it("GET /custodia/ping sin sesión → 401", async () => {
    const res = await request(app.getHttpServer()).get("/custodia/ping");
    expect(res.status).toBe(401);
  });

  it("con admin_municipal (seed) → 200, devuelve tenant, y registra auditoría", async () => {
    // el seed crea admin@iquique.cl / rol admin_municipal en la org Iquique
    const email = "admin@iquique.cl";
    const password =
      process.env["SEED_ADMIN_PASSWORD"] ?? "Iquique-Admin-2026!";
    const signin = await request(app.getHttpServer())
      .post("/api/auth/sign-in/email")
      .send({ email, password });
    expect(signin.status).toBe(200);
    const cookie = signin.headers["set-cookie"];
    expect(cookie).toBeTruthy();

    const res = await request(app.getHttpServer())
      .get("/custodia/ping")
      .set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(typeof res.body.tenantId).toBe("string");
    expect(res.body.rol).toBe("admin_municipal");

    // verifica que se escribió una fila de auditoría del ping para ese tenant
    const { sql } = createDbClient(OWNER);
    try {
      const rows =
        await sql`SELECT accion, recurso FROM bitacora_auditoria WHERE tenant_id = ${res.body.tenantId} AND accion = 'ping' ORDER BY created_at DESC LIMIT 1`;
      expect(rows[0]?.["recurso"]).toBe("custodia");
    } finally {
      await sql.end();
    }
  });
});
```

Nota: el password del admin del seed viene de `SEED_ADMIN_PASSWORD` (ver `.env.example`); ajusta el fallback al valor real usado por el seed en dev. Si el seed no está aplicado en la BD local, córrelo primero (`pnpm --filter @plataforma/auth run db:seed` o el script equivalente).

- [ ] **Step 5: Correr el e2e**

Run (BD arriba + seed aplicado): `pnpm --filter @plataforma/api exec vitest run test/fundacion-api.e2e.spec.ts`
Expected: primero FAIL (módulos/endpoint inexistentes), luego PASS tras Steps 1-3. Ajusta DI de `SesionGuard` si Nest lo reporta (Step 3 nota).

- [ ] **Step 6: Verificación integral de 2a**

Run:

```bash
pnpm --filter @plataforma/auth test
pnpm --filter @plataforma/api test
pnpm turbo run build lint typecheck --filter=@plataforma/api --filter=@plataforma/auth
```

Expected: todo verde (incluye los tests preexistentes de identidad/salud/autorizacion/auditoria, que no deben romperse).

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/main.ts apps/api/src/app.module.ts apps/api/src/modules/custodia/ apps/api/test/fundacion-api.e2e.spec.ts
git commit -m "$(cat <<'EOF'
feat(api): body-parser selectivo + endpoint custodia protegido + e2e de cadena

Cierra la Fase 2a: sesion->tenant + autz deny-by-default + auditoria append-only
probados end-to-end (401/403/200 + fila de bitacora).

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Self-Review (cobertura vs. brechas del mapa)

- **Extracción sesión→tenant** → Task 2 (`SesionGuard` + `@SesionActual`). ✅
- **Provider DB `app_role`** → Task 1 (`DbModule`/`APP_SQL`). ✅
- **Registrar servicios en DI** → Task 3 (`AutorizacionModule`) + Task 4 (`AuditoriaModule`). ✅
- **`registrar()` con serialización de cadena** → Task 4 (advisory lock por tenant). ✅
- **Statement `custodia`** → Task 3. ✅
- **body-parser selectivo** → Task 5. ✅
- **Deps en apps/api** → Task 1 (`@plataforma/crypto`, `@plataforma/contracts`, `postgres`). ✅
- **Prueba end-to-end de la cadena** → Task 5 (e2e 401/403/200 + auditoría). ✅

**Deuda de SP-1 saldada aquí:** `registrar()` con identidad de sesión + head serializado (Task 4); `AutorizacionService`/`AuditoriaService` cableados a HTTP (Tasks 3-4).

**Fuera de 2a (van en 2b):** CRUD de la ficha de custodia; cifrado real de PII con DEK por tenant + búsqueda por blind index; máquina de estados + historial + pago + entrega; job de la regla de 30 días; adjuntos (StoragePort). Fase 3: remate + enlace alerta. Fase 4: PWA web. Fase 5: ETL.

**Puntos verificados durante la ejecución:** Better Auth runtime `1.6.23`;
`getSession`/`getActiveMember`/`fromNodeHeaders`; `tx.json`; DI de
`SesionGuard` mediante token explícito; selección de organización con
`organization/set-active`; 16 escritores concurrentes sin bifurcar la cadena.
