# 🏛️ Plataforma de Alertas Municipales

**Plataforma SaaS multi-municipalidad de alertas urbanas casi en tiempo real.**
Piloto: **Municipalidad de Iquique** (primer tenant) · Región de Tarapacá, Chile.

![Node](https://img.shields.io/badge/Node.js-24%20LTS-339933?logo=nodedotjs&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-9.15-F69220?logo=pnpm&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18%20%2B%20PostGIS%203.6-4169E1?logo=postgresql&logoColor=white)
[![CI](https://github.com/TeguiHD/RegistrosMunicipales/actions/workflows/ci.yml/badge.svg)](https://github.com/TeguiHD/RegistrosMunicipales/actions/workflows/ci.yml)

---

## ¿Qué es?

Un centro de monitoreo para municipios: los **digitadores** registran eventos urbanos
(seguridad, emergencias, tránsito, servicios), los **operadores y supervisores** los
despachan y siguen en un mapa en vivo, y las **jefaturas** ven analítica de su área.
Cada municipalidad es un _tenant_ aislado con sus propios usuarios, roles y datos.

Diseñado desde el día cero para cumplir la normativa chilena — **Ley 21.719 de
Protección de Datos Personales** (vigencia 01-dic-2026), Ley 21.663 (Ciberseguridad/ANCI)
y Ley 21.180 (Transformación Digital del Estado) — como requisito de arquitectura,
no como capa documental.

## Estado del proyecto

| Sprint                             | Alcance                                                                          | Estado                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| **SP-0 Fundaciones**               | Monorepo, tooling, CI, Postgres+PostGIS, boundaries por ESLint                   | ✅ Completo (en `master`)                                    |
| **SP-1 Identidad & Multi-tenancy** | Auth, 10 roles RBAC+ABAC, RLS probada por test, crypto, bitácora, seed           | ✅ Integrado en `master` (PR #1)                             |
| **SP-CV Fase 1**                   | Contratos + 16 tablas de Custodia Vehicular, RLS y append-only                   | ✅ Integrado en `master` (PR #2)                             |
| **SP-CV Fase 2a**                  | Sesión→tenant, pool `app_role`, autorización global, auditoría persistente y E2E | 🟡 Implementado/endurecido; replay de BD, CI y PR pendientes |
| SP-2 / SP-CV Fase 2b               | Dominio de alertas y CRUD/workflow de custodia                                   | ⏳ Próximo                                                   |
| SP-3 Dominio de alertas + ingesta  | CRUD, workflow, tiempo real (SSE)                                                | 📋 Planificado                                               |
| SP-4 Dashboard                     | Evolución del centro de monitoreo sobre datos reales                             | 📋 Planificado (primer widget ya en `apps/web`)              |
| SP-5+                              | PWA offline, cumplimiento 21.719, hardening y despliegue                         | 📋 Planificado                                               |

## Arquitectura

Monolito modular con **Screaming Architecture**: las carpetas gritan el dominio
municipal, no la capa técnica. Frontend con Feature-Sliced Design; backend NestJS
con un módulo por dominio y boundaries impuestos por ESLint (importar los internals
de otro módulo **rompe el lint**).

```mermaid
graph LR
  subgraph Cliente
    W["apps/web · Next.js 16<br/>PWA + dashboard (FSD)"]
  end
  subgraph Servidor
    A["apps/api · NestJS 11<br/>identidad · autorizacion · auditoria · salud · custodia"]
  end
  subgraph Datos
    P[("PostgreSQL 18 + PostGIS<br/>RLS forzada por tenant")]
  end
  W -->|"HTTP / SSE (SP-3)"| A
  A -->|"app_role (sin BYPASSRLS)<br/>withTenant → SET LOCAL"| P
  AUTH["packages/auth · Better Auth<br/>10 roles RBAC + organization"] -->|"conexión owner"| P
  A --- AUTH
  W & A --- C["packages/crypto<br/>argon2id · AES-256-GCM · blind index"]
```

### Estructura del monorepo

```
apps/
  web/            Next.js 16 (App Router) — app/ es SOLO routing; la UI vive en src/ (FSD)
  api/            NestJS 11 — src/modules/{identidad,autorizacion,auditoria,salud,custodia}
packages/
  auth/           Better Auth: 10 roles RBAC, organización=tenant, seed de Iquique
  crypto/         argon2id (ASVS v5) · AES-256-GCM con AAD · blind index HMAC · KMS envelope
  db/             Drizzle + postgres.js · schema · migraciones · withTenant · tests RLS
  contracts/      DTOs/Zod compartidos: RUT, patente, estados y contratos de custodia
  config/         ESLint flat config + boundaries · tsconfig · prettier compartidos
infra/            docker-compose de Postgres 18 + PostGIS 3.6 (dev local)
docs/             Spec de diseño · planes por sprint · ADRs (decisiones de arquitectura)
DEMO/             Prototipo original (HTML único) que inspiró el producto
```

## Seguridad — lo que ya está construido y probado

- 🔒 **Aislamiento multi-tenant por RLS de PostgreSQL, probado por test.** `FORCE ROW LEVEL
SECURITY` + rol de aplicación `NOSUPERUSER NOBYPASSRLS` + política `USING`/`WITH CHECK` +
  `CHECK (tenant_id <> '')` + guard en `withTenant`. El test de aislamiento fue **verificado
  por mutación**: se rompió la política a propósito y el test falló como debe.
- 🔑 **Contraseñas con argon2id** (parámetros OWASP ASVS v5: m=19456, t=2, p=1). Jamás
  cifrado reversible.
- 🛡️ **Cifrado de campo AES-256-GCM** con AAD (binding de contexto) + **blind index**
  HMAC-SHA256 con separación de dominio, listos para los datos personales de SP-2.
- 📜 **Bitácora de auditoría append-only**: UPDATE/DELETE/TRUNCATE rechazados por la BD,
  cadena v2 que liga identidad/ID/timestamp, cabeza O(1), constraints anti-fork
  y RLS. La BD impone estructura/enlace; el verificador operacional recalcula
  el contenido criptográfico.
- 🚫 **Autorización RBAC deny-by-default global**: toda ruta exige sesión +
  permiso salvo `@Publico`; 10 roles municipales y multirrol fail-closed. El
  evaluador ABAC por departamento ya impide mezclar permiso/alcance entre
  roles, pero su cableado resource-aware corresponde a los handlers de 2b.
- 🏢 **Tenants solo por provisión**: la creación self-service de organizaciones está
  deshabilitada — los municipios se dan de alta por seed/operaciones.
- ⚡ **Fail-fast en producción**: sin `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`,
  `DATABASE_URL` o `APP_DATABASE_URL` el arranque revienta; el seed exige además
  `SEED_ADMIN_PASSWORD`. Las dos URLs PostgreSQL deben resolver al mismo
  host/puerto/base y usar roles explícitos distintos (`app_role` sólo para
  dominio). Admiten un único host y únicamente `sslmode` como query param; las
  migraciones aplican la misma validación y exigen `sslmode=verify-full` en
  producción. Los fallbacks solo existen en `development`/`test` explícitos.
- 📦 **Cuerpos de autenticación acotados**: `/api/auth/*` preserva JSON/form
  para Better Auth, pero rechaza sobre 64 KiB tanto por `Content-Length` como
  por `Transfer-Encoding: chunked`.

### Los 10 roles

`super_admin` · `admin_municipal` · `dpo` · `supervisor` · `operador` · `digitador` ·
`jefe_departamento` · `funcionario_terreno` · `consulta` · `integracion`

## Inicio rápido (desarrollo)

Requisitos: **Node.js 24 LTS**, **pnpm 9.15.x**, Docker o Podman.

```bash
# 1. Dependencias
pnpm install

# 2. Cargar explícitamente el perfil local (el repo no usa dotenv implícito)
set -a
. ./.env.example
set +a

# 3. Postgres 18 + PostGIS local (con Podman rootless: exportar DOCKER_HOST)
docker compose -f infra/docker-compose.yml up -d --wait

# Provisionamiento DEV explícito; las migraciones nunca crean un password conocido
docker exec -i alertas-postgres psql -U alertas -d postgres \
  -v ON_ERROR_STOP=1 < infra/postgres/init/02-app-role-dev.sql

# 4. Instalación fresca: migraciones + RLS (para una BD con auditoría v1,
#    seguir primero el runbook enlazado debajo; requiere mantenimiento)
pnpm --filter @plataforma/db db:migrate
for migration in packages/db/drizzle/900{1..8}_*.sql; do
  docker exec -i alertas-postgres \
    psql -U alertas -d alertas -v ON_ERROR_STOP=1 < "$migration"
done

# 5. Seed del tenant piloto; Turbo construye primero las dependencias workspace
pnpm turbo build --filter=@plataforma/auth
pnpm --filter @plataforma/auth db:seed

# 6. Verificación estática (los tests con BD usan un perfil separado; ver abajo)
pnpm turbo lint typecheck build

# 7. Desarrollo
pnpm --filter @plataforma/web dev    # http://localhost:3000
pnpm --filter @plataforma/api dev    # http://localhost:3001
```

Variables de desarrollo: [.env.example](.env.example). Perfil aislado de tests:
[.env.test.example](.env.test.example). El replay y la transición de auditoría
v1→v2 están documentados en
[packages/db/drizzle/README.md](packages/db/drizzle/README.md).

## Tests

Los tests de API/auth/DB escriben datos y fallan antes de arrancar si
`DATABASE_URL` y `APP_DATABASE_URL` no apuntan a la misma base cuyo nombre
contenga `test` o `ci`. Para preparar el perfil local una sola vez:

```bash
# Dentro del contenedor local (usar `podman` en lugar de `docker` si aplica)
docker exec alertas-postgres createdb -U alertas alertas_test
docker exec -i alertas-postgres psql -U alertas -d postgres \
  -v ON_ERROR_STOP=1 < infra/postgres/init/02-app-role-dev.sql
docker exec alertas-postgres psql -U alertas -d alertas_test \
  -v ON_ERROR_STOP=1 \
  -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;"

set -a
. ./.env.test.example
set +a

pnpm --filter @plataforma/db db:migrate
for migration in packages/db/drizzle/900{1..8}_*.sql; do
  docker exec -i alertas-postgres \
    psql -U alertas -d alertas_test -v ON_ERROR_STOP=1 < "$migration"
done

pnpm turbo test --concurrency=1                  # toda la suite, sin caché
pnpm --filter @plataforma/db test -- rls         # aislamiento RLS multi-tenant
pnpm --filter @plataforma/api test:e2e -- identidad  # e2e contra better-auth
```

`ALLOW_TEST_DATABASE_MUTATION=true` existe sólo como opt-in consciente para una
base local compartida; no se usa en CI ni es aceptable en producción.
El CI de GitHub Actions levanta PostGIS, aplica migraciones + RLS sobre una base
fresca, reproduce un upgrade v1 en otra base conservando el journal real de
Drizzle, ejecuta una build con `NODE_ENV=production` y separa los E2E para que
corran secuencialmente en un único worker.

## Antes de producción

La Fase 2a entrega una fundación endurecida, no una autorización para exponer el
servicio a Internet. Quedan como gates explícitos:

- el signup HTTP ya falla cerrado en `production`; todavía se deben integrar
  verificación de correo, MFA y rate limiting para identidades administrativas;
- retirar el `POST /custodia/ping` temporal (escribe auditoría) y publicar
  `/health/db` sólo por red interna, con timeout/rate limit;
- custodiar `app_role` como secreto de servicio sin acceso SQL genérico. Un
  caller con esa credencial aún puede construir un evento nuevo falso con hash
  matemáticamente válido: PostgreSQL valida append-only/linealidad, no la
  autenticidad del actor;
- ejecutar `pnpm --filter @plataforma/api audit:verify` de forma periódica y
  antes/después de migraciones, y anclar heads mediante WORM/firma externa
  antes del primer despliegue real;
- usar `NODE_ENV=production`, URLs PostgreSQL con
  `sslmode=verify-full`, secretos gestionados y una credencial de mantenimiento
  separada para los verificadores.

## Documentación

| Documento                                                                                    | Qué contiene                             |
| -------------------------------------------------------------------------------------------- | ---------------------------------------- |
| [Spec de diseño](docs/superpowers/specs/2026-06-29-plataforma-alertas-municipales-design.md) | Diseño canónico completo (SP-0..10)      |
| [Planes por sprint](docs/superpowers/plans/)                                                 | Planes de implementación tarea por tarea |
| [ADRs](docs/adr/)                                                                            | Decisiones de arquitectura y su porqué   |
| [AGENTS.md](AGENTS.md)                                                                       | Convenciones para humanos y agentes      |

## Cumplimiento normativo (Chile)

- **Ley 21.719** (datos personales, vigencia 01-dic-2026): privacidad desde el diseño —
  minimización, cifrado de campo, bitácora inmutable para accountability, derechos ARCO+
  planificados en SP-5+. El tratamiento municipal se funda en el ejercicio de funciones
  públicas, no en consentimiento.
- **Ley 21.663 / ANCI**: reporte de incidentes con escalera 3h/72h/15 días — la detección
  y evidencia se apoyan en la bitácora append-only.
- **Ley 21.180**: interoperabilidad y expediente electrónico como principios de diseño.

---

**Metodología:** desarrollo dirigido por especificación con TDD, revisión adversarial
por tarea y review final de rama; cada decisión de versión y normativa se verifica
contra fuentes vivas, nunca de memoria. Convenciones en [AGENTS.md](AGENTS.md).
