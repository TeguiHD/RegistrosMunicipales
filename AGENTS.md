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
