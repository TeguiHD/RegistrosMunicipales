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

## Addendum — alcance real implementado (2026-07-11, cierre SP-1)
- **RLS aplica a las tablas de dominio** (`departamento`, `bitacora_auditoria` y
  todas las futuras tablas de negocio): `ENABLE` + `FORCE ROW LEVEL SECURITY`,
  política `USING`/`WITH CHECK` sobre `current_setting('app.tenant_id', true)`,
  y backstop `CHECK (tenant_id <> '')`.
- **Las tablas de identidad de Better Auth quedan FUERA de RLS** (`user`, `session`,
  `account`, `verification`, `organization`, `member`, `invitation`): `organization`
  ES el tenant (`organization.id` = `tenant_id`) y better-auth las administra con
  la conexión *owner* (`DATABASE_URL`), que necesita acceso pleno a sus tablas.
- **Doble conexión deliberada:** el dominio SIEMPRE va por `app_role`
  (`APP_DATABASE_URL`, `NOSUPERUSER NOBYPASSRLS`) dentro de `withTenant`
  (transacción + `SET LOCAL app.tenant_id`, con rechazo de tenant vacío);
  la identidad va por la conexión owner. Mezclarlas anula el aislamiento.
- El aislamiento está **probado por test y verificado por mutación**
  (`packages/db/src/rls-isolation.test.ts`): romper la política pone el test en rojo.
