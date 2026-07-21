# Convenciones para agentes y humanos

- **Arquitectura:** Screaming Architecture. Carpetas por dominio, no por capa técnica.
- **Boundaries:** impuesto por ESLint en `apps/api/src/modules/*` — cada módulo expone solo su `index.ts`; importar internals de otro módulo rompe el lint. Todos los dominios del api (`salud`, `identidad`, `autorizacion`, `auditoria`, `custodia`) viven bajo `src/modules/`; infraestructura transversal vive en `src/shared/`. `apps/web/src/` (FSD) ya existe; sumará su propia regla de boundaries cuando tenga más de un slice.
- **Backend:** NestJS, un módulo por dominio, `domain/application/infrastructure` interno. Prohibido acceso cross-module a la BD.
- **Frontend:** Next.js App Router; `app/` SOLO routing; la lógica vive en `src/` (FSD).
- **Tamaño de archivo:** ~300-400 líneas máx, responsabilidad única.
- **Naming:** carpetas `kebab-case`; `*.service.ts`, `*.repository.ts`, `*.schema.ts`.
- **Tests:** junto a la feature; TDD (test falla → implementa → pasa).
- **Multi-tenancy:** las tablas de DOMINIO (`departamento`, `bitacora_auditoria`, `auditoria_cadena_cabeza`, tablas de custodia y futuras) llevan `tenant_id` + RLS forzada + `CHECK (tenant_id <> '')`, y se acceden como `app_role` (sin BYPASSRLS ni `CREATE`/`TEMPORARY`) vía `withTenant`/`TenantUnitOfWork`. `DATABASE_URL` y `APP_DATABASE_URL` declaran host/usuario explícitos, usan roles distintos (`APP_DATABASE_URL` = `app_role`) y deben apuntar exactamente al mismo host/puerto/base; sólo se admite `sslmode` como query param. Las tablas de identidad de Better Auth (`user`, `session`, `organization`, `member`, …) NO llevan RLS: `organization` ES el tenant y las gestiona better-auth por la conexión owner (`DATABASE_URL`). Nunca confiar en params del cliente para el tenant — siempre desde la sesión verificada. Detalle: ADR 0005 (addendum).
- **Atomicidad de negocio:** toda mutación de dominio y su evento de auditoría se confirman en la misma `TenantUnitOfWork`, usando `AuditoriaService.registrarEn`; `registrar()` separado sólo sirve para eventos sin mutación de negocio.
- **HTTP deny-by-default:** el guard global exige sesión y permiso. `@Publico` es una excepción revisada, mínima y probada; una metadata de permiso, incluso a nivel de clase, siempre prevalece.
- **Auditoría:** PostgreSQL impone append-only, RLS y linealidad, pero no autentica el contenido de un `INSERT` directo. Restringir la credencial `app_role`, ejecutar `audit:verify` operacionalmente y anclar heads en WORM/firma externa antes de producción.
- **Seguridad:** ver `docs/adr/0005` y el spec; cifrado/hashing/auditoría no son opcionales.
- **Idioma:** dominio y docs en español; código idiomático en inglés.
