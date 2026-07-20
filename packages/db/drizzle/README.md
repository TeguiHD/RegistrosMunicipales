# Migraciones — historia de replay

Este directorio mezcla dos mecanismos **deliberadamente separados**:

## 1. Migraciones de Drizzle (carpetas con timestamp)

Schema de tablas (better-auth + dominio). Se aplican con:

```bash
pnpm --filter @plataforma/db db:migrate
```

Drizzle lleva su propio journal; no tocar las carpetas generadas a mano.
El schema fuente vive en `../src/schema/` y `drizzle.config.ts` lo lista como
**array explícito de archivos** (no directorio — el barrel `index.ts` duplicaría
tablas): toda tabla nueva debe agregarse a ese array.

## 2. SQL crudo fuera del journal: `9001_*.sql` y `9002_*.sql`

Roles, RLS, políticas, triggers y constraints que drizzle-kit no modela.
**NO los aplica `db:migrate`** — se aplican con psql, como rol *owner*
(no `app_role`), DESPUÉS de las migraciones y en orden:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9001_rls_departamento.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9002_auditoria_append_only.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9003_rls_catalogos.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9004_rls_custodia.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9005_historial_append_only.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9006_rls_satelites.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9007_rls_remate.sql
```

Ambos son **idempotentes** (guards `IF NOT EXISTS` / `CREATE OR REPLACE`):
re-aplicarlos es seguro. El CI hace exactamente esta secuencia sobre una base
fresca en cada PR (`.github/workflows/ci.yml`).

> ⚠️ El password `app_dev` del rol `app_role` en 9001 es **solo desarrollo**.
> En cualquier despliegue real el rol se provisiona con secreto gestionado
> (el guard `IF NOT EXISTS` no pisa un rol ya provisionado).

Contenido:
- **9001**: rol `app_role` (NOSUPERUSER, NOBYPASSRLS) + RLS forzada y política de
  aislamiento en `departamento` + `CHECK (tenant_id <> '')`.
- **9002**: bitácora `bitacora_auditoria` append-only — GRANT solo SELECT/INSERT,
  REVOKE UPDATE/DELETE/TRUNCATE, trigger que rechaza mutaciones, RLS + CHECK.
- **9003**: RLS forzada + política de aislamiento en los 8 catálogos de custodia.
- **9004**: RLS forzada en `custodia` + CHECK de `estado_actual` válido.
- **9005**: `custodia_estado_historial` append-only (GRANT SELECT/INSERT, trigger anti-mutación, REVOKE TRUNCATE).
- **9006**: RLS forzada en satélites (`propietario`, `pago_arancel`, `entrega`, `adjunto`).
- **9007**: RLS forzada en `remate` y `remate_item`.
