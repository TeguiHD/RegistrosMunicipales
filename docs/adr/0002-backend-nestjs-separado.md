# 0002 — Backend NestJS separado
## Estado: Aceptada (2026-06-29)
## Contexto
Se necesita near-real-time (SSE sobre LISTEN/NOTIFY) que requiere proceso de
larga vida, y un dominio modular para futura app móvil e ingesta por API.
## Decisión
NestJS como `apps/api` independiente; Next.js queda como cliente web/PWA + BFF.
## Consecuencias
Más piezas de infra, pero dominio limpio y real-time viable (no serverless puro).
