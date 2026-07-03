# 0003 — ORM Drizzle
## Estado: Aceptada (2026-06-29)
## Contexto
El sistema vive de PostGIS + RLS + particionado + SQL crudo (ST_AsMVT,
ST_ClusterDBSCAN, SET LOCAL).
## Decisión
Drizzle ORM (pin exacto en rc) por su ergonomía con SQL crudo, PostGIS y RLS.
## Consecuencias
Riesgo de breaking changes hasta 1.0 estable → pin exacto y revisión por bump.
Alternativa descartada: Prisma 7 (más maduro pero PostGIS/RLS incómodos).
