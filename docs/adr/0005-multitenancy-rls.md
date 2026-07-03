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
