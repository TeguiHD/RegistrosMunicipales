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
tablas): toda tabla nueva debe agregarse a ese array. La configuración exige
`NODE_ENV` explícito, no usa fallback owner en producción y aplica las mismas
barreras de URL/TLS que el runtime: host y usuario explícitos, base simple,
sin fragmentos ni multi-host y sólo `sslmode` como query param.

## 2. SQL crudo fuera del journal: `9001_*.sql`–`9008_*.sql`

Roles, RLS, políticas, triggers y constraints que drizzle-kit no modela.
**NO los aplica `db:migrate`** — se aplican con psql, como rol _owner_
(no `app_role`), DESPUÉS de las migraciones y en orden:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9001_rls_departamento.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9002_auditoria_append_only.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9003_rls_catalogos.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9004_rls_custodia.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9005_historial_append_only.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9006_rls_satelites.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9007_rls_remate.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/db/drizzle/9008_auditoria_cadena.sql
```

Son scripts repetibles **bajo sus precondiciones documentadas**, no un motor
general de reconciliación de drift. Por ejemplo, `9001` no corrige atributos de
un rol preexistente: el arranque de la API lo valida y falla cerrado. `9008` sí
reconcilia exactamente sus constraints, policies y ACL, pero toma
`ACCESS EXCLUSIVE`, reescanea la historia y reconstruye índices: **cada
ejecución o replay requiere API/workers detenidos**. El workflow de CI contiene
una instalación fresca y una lane separada de upgrade v1, owner sin BYPASSRLS,
drift ACL/policy y replay doble (`.github/workflows/ci.yml`).

### Actualizar una base que ya contiene auditoría v1

La transición de auditoría v1→v2 es una migración con **ventana de
mantenimiento**, no un despliegue rolling. El orden es obligatorio:

1. tomar snapshot/backup verificable y detener API, workers y cualquier
   escritor de `bitacora_auditoria`;
2. comprobar que no haya membresías duplicadas antes de crear su índice único:

   ```sql
   SELECT organization_id, user_id, count(*)
   FROM member
   GROUP BY organization_id, user_id
   HAVING count(*) > 1;
   ```

3. compilar la API nueva y verificar criptográficamente toda la historia v1
   **antes** de modificar el esquema;
4. ejecutar las migraciones Drizzle;
5. reproducir `9001`–`9008` como owner real de las tablas;
6. ejecutar el verificador integral v1/v2 y los postchecks RLS/ACL;
7. desplegar/iniciar la API nueva, que escribe exclusivamente v2.

```bash
pnpm turbo build --filter=@plataforma/api

# Ambas URLs deben alcanzar exactamente host/puerto/base iguales; el CLI lo
# verifica y falla si difieren. La credencial de mantenimiento debe ser
# SUPERUSER o BYPASSRLS. En producción ambas URLs usan sslmode=verify-full.
NODE_ENV=production \
DATABASE_URL="$URL_OWNER" \
AUDIT_MAINTENANCE_DATABASE_URL="$URL_MANTENCION" \
  pnpm --filter @plataforma/api audit:verify-v1

NODE_ENV=production DATABASE_URL="$URL_OWNER" \
  pnpm --filter @plataforma/db db:migrate
for migration in packages/db/drizzle/900{1..8}_*.sql; do
  psql "$URL_OWNER" -v ON_ERROR_STOP=1 -f "$migration"
done

NODE_ENV=production \
DATABASE_URL="$URL_OWNER" \
AUDIT_MAINTENANCE_DATABASE_URL="$URL_MANTENCION" \
  pnpm --filter @plataforma/api audit:verify
```

El verificador falla si no puede saltar RLS, si encuentra texto no canónico,
un hash/ID/timestamp alterado, fork, ciclo, fragmento desconectado o cabeza
desviada. Una historia vacía también falla, salvo opt-in consciente
`ALLOW_EMPTY_AUDIT_VERIFICATION=true`; ese opt-in sólo corresponde a una base
confirmadamente nueva. `9008` toma locks exclusivos, hace su propio preflight
estructural sin ceguera RLS, reconcilia policies/ACL, reconstruye la cabeza por
tenant y desde entonces rechaza nuevos eventos que no sean v2. En una
instalación fresca no se ejecuta el verificador previo: basta `db:migrate` →
`9001`…`9008`; el verificador integral sí se recomienda como postcheck.

> `9001` jamás instala un password conocido: si `app_role` no existe, lo crea
> `NOLOGIN`. Desarrollo lo provisiona explícitamente mediante
> `infra/postgres/init/02-app-role-dev.sql`; CI hace lo mismo dentro de su
> contenedor efímero. Producción debe crear/alterar el rol por secret manager
> antes de iniciar la API. El preflight de `DbModule` rechaza superuser,
> BYPASSRLS, memberships, ownership/CREATE/TEMPORARY, acceso a identidad y
> funciones `SECURITY DEFINER` no permitidas. `9001` revoca `CREATE`/`TEMPORARY`
> de `PUBLIC` y `app_role`: `pg_temp` se busca implícitamente para relaciones y
> no puede quedar disponible para sombrear tablas de dominio.

La verificación integral recalcula hashes, pero no convierte la credencial
`app_role` en identidad criptográfica. Un caller SQL con esa credencial puede
fabricar un **evento nuevo** coherente y hasheado; por eso no debe existir acceso
SQL genérico, `audit:verify` debe operarse periódicamente y las heads deben
anclarse en WORM/firma externa antes de producción.

Contenido:

- **9001**: rol `app_role` fail-safe `NOLOGIN` si falta, revocación de
  `CREATE`/`TEMPORARY`, RLS forzada y política de aislamiento en
  `departamento` + `CHECK (tenant_id <> '')`.
- **9002**: bitácora `bitacora_auditoria` append-only — GRANT solo SELECT/INSERT,
  REVOKE UPDATE/DELETE/TRUNCATE, trigger que rechaza mutaciones, RLS + CHECK.
- **9003**: RLS forzada + política de aislamiento en los 8 catálogos de custodia.
- **9004**: RLS forzada en `custodia` + CHECK de `estado_actual` válido.
- **9005**: `custodia_estado_historial` append-only (GRANT SELECT/INSERT, trigger anti-mutación, REVOKE TRUNCATE).
- **9006**: RLS forzada en satélites (`propietario`, `pago_arancel`, `entrega`, `adjunto`).
- **9007**: RLS forzada en `remate` y `remate_item`.
- **9008**: cadena de auditoría lineal por tenant — preflight completo sin
  ceguera RLS, hashes/sucesores/génesis únicos, FK al evento anterior, tabla
  de cabeza O(1) con RLS y triggers que serializan el enlace incluso en inserts
  directos (el hash del contenido se recalcula en la aplicación/verificador).
