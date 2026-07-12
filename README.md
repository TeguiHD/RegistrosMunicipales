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
Cada municipalidad es un *tenant* aislado con sus propios usuarios, roles y datos.

Diseñado desde el día cero para cumplir la normativa chilena — **Ley 21.719 de
Protección de Datos Personales** (vigencia 01-dic-2026), Ley 21.663 (Ciberseguridad/ANCI)
y Ley 21.180 (Transformación Digital del Estado) — como requisito de arquitectura,
no como capa documental.

## Estado del proyecto

| Sprint | Alcance | Estado |
|---|---|---|
| **SP-0 Fundaciones** | Monorepo, tooling, CI, Postgres+PostGIS, boundaries por ESLint | ✅ Completo (en `master`) |
| **SP-1 Identidad & Multi-tenancy** | Auth, 10 roles RBAC+ABAC, RLS probada por test, crypto, bitácora, seed | ✅ Código completo (rama `sp-1-identidad-multitenancy`, en revisión final) |
| SP-2 Base de datos de dominio | Esquema de alertas, catálogos, cifrado de campos reales | ⏳ Próximo |
| SP-3 Dominio de alertas + ingesta | CRUD, workflow, tiempo real (SSE) | 📋 Planificado |
| SP-4 Dashboard | Evolución del centro de monitoreo sobre datos reales | 📋 Planificado (primer widget ya en `apps/web`) |
| SP-5+ | PWA offline, cumplimiento 21.719, hardening y despliegue | 📋 Planificado |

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
    A["apps/api · NestJS 11<br/>identidad · autorizacion · auditoria · salud"]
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
  api/            NestJS 11 — src/modules/{identidad,autorizacion,auditoria,salud}
packages/
  auth/           Better Auth: 10 roles RBAC, organización=tenant, seed de Iquique
  crypto/         argon2id (ASVS v5) · AES-256-GCM con AAD · blind index HMAC · KMS envelope
  db/             Drizzle + postgres.js · schema · migraciones · withTenant · tests RLS
  contracts/      DTOs/Zod compartidos (se llena en SP-2)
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
- 📜 **Bitácora de auditoría append-only**: UPDATE/DELETE/TRUNCATE rechazados por la BD
  (trigger + REVOKE), hash-chain que cubre la atribución (tenant/actor) de cada entrada.
- 🚫 **Autorización deny-by-default**: 10 roles municipales (RBAC de Better Auth) + scaffolding
  ABAC por departamento; endurecida contra claves hostiles de prototipo.
- 🏢 **Tenants solo por provisión**: la creación self-service de organizaciones está
  deshabilitada — los municipios se dan de alta por seed/operaciones.
- ⚡ **Fail-fast en producción**: sin `BETTER_AUTH_SECRET`, `DATABASE_URL` o
  `SEED_ADMIN_PASSWORD` el arranque revienta; los fallbacks solo existen en desarrollo.

### Los 10 roles

`super_admin` · `admin_municipal` · `dpo` · `supervisor` · `operador` · `digitador` ·
`jefe_departamento` · `funcionario_terreno` · `consulta` · `integracion`

## Inicio rápido (desarrollo)

Requisitos: **Node.js 24 LTS**, **pnpm 9.15.x**, Docker o Podman.

```bash
# 1. Dependencias
pnpm install

# 2. Postgres 18 + PostGIS local (con Podman rootless: exportar DOCKER_HOST al socket de podman)
docker compose -f infra/docker-compose.yml up -d

# 3. Migraciones + RLS (el orden importa; ambas partes son idempotentes)
pnpm --filter @plataforma/db db:migrate
psql postgres://alertas:alertas_dev@localhost:5432/alertas -v ON_ERROR_STOP=1 -f packages/db/drizzle/9001_rls_departamento.sql
psql postgres://alertas:alertas_dev@localhost:5432/alertas -v ON_ERROR_STOP=1 -f packages/db/drizzle/9002_auditoria_append_only.sql

# 4. Seed del tenant piloto (Iquique + admin_municipal, idempotente)
pnpm --filter @plataforma/auth db:seed

# 5. Todo el pipeline (lint + typecheck + build + tests)
pnpm turbo lint typecheck build test

# 6. Desarrollo
pnpm --filter @plataforma/web dev    # http://localhost:3000
pnpm --filter @plataforma/api dev    # http://localhost:3001
```

Variables de entorno: ver [.env.example](.env.example). El detalle del replay de
migraciones está en [packages/db/drizzle/README.md](packages/db/drizzle/README.md).

## Tests

```bash
pnpm turbo test                                    # toda la suite
pnpm --filter @plataforma/db vitest run rls        # la joya: aislamiento RLS multi-tenant
pnpm --filter @plataforma/api vitest run identidad # e2e de registro contra better-auth
```

El CI de GitHub Actions levanta PostGIS, aplica migraciones + RLS sobre una base
fresca y corre el pipeline completo en cada PR.

## Documentación

| Documento | Qué contiene |
|---|---|
| [Spec de diseño](docs/superpowers/specs/2026-06-29-plataforma-alertas-municipales-design.md) | Diseño canónico completo (SP-0..10) |
| [Planes por sprint](docs/superpowers/plans/) | Planes de implementación tarea por tarea |
| [ADRs](docs/adr/) | Decisiones de arquitectura y su porqué |
| [AGENTS.md](AGENTS.md) | Convenciones para humanos y agentes |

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
