# 0001 — Stack y arquitectura
## Estado: Aceptada (2026-06-29)
## Contexto
Plataforma multi-municipalidad que parte como piloto en Iquique y debe escalar.
## Decisión
Monolito modular en monorepo Turborepo; `apps/web` (Next.js 16) + `apps/api`
(NestJS 11) + `packages/*`. Screaming Architecture + FSD. Versiones verificadas
jun-2026 (ver spec, Apéndice A).
## Consecuencias
80% de la claridad de microservicios sin su costo. Señales de extracción
definidas (>~20 devs, módulo con 10× tráfico): candidatos `notificaciones`, `ingesta`.
