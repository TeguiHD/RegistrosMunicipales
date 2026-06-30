# Plataforma de Alertas Municipales

Plataforma SaaS multi-municipalidad de alertas urbanas casi en tiempo real.
Piloto: Iquique (primer tenant).

- **Diseño canónico:** `docs/superpowers/specs/2026-06-29-plataforma-alertas-municipales-design.md`
- **Demo original:** `DEMO/`
- **Plan actual:** SP-0 Fundaciones (`docs/superpowers/plans/2026-06-29-sp0-fundaciones.md`)

## Requisitos
- Node.js 24 LTS (`nvm use`)
- pnpm (vía `corepack enable`)
- Docker (para Postgres+PostGIS local)

## Inicio rápido
```bash
corepack enable
pnpm install
docker compose -f infra/docker-compose.yml up -d
pnpm turbo build lint test
```
