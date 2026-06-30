# Plataforma de Alertas Municipales — Documento de Diseño (Arquitectura Maestra)

| Campo | Valor |
|---|---|
| **Fecha** | 2026-06-29 |
| **Estado** | Aprobado (diseño) — pendiente de revisión final del usuario |
| **Autor** | Equipo + Claude (Opus 4.8) |
| **Alcance del doc** | Arquitectura maestra de la plataforma + spec detallado del primer entregable (SP-0 + SP-1) |
| **Working name** | `plataforma-alertas` (Iquique = primer tenant) |
| **Hito legal duro** | Ley 21.719 vigente **01-dic-2026** |

> Todas las afirmaciones de versiones y de normativa fueron **investigadas en fuentes vivas y verificadas adversarialmente** en jun-2026 (ver Apéndice A). El corte de conocimiento del modelo es ene-2026, por eso no se confió en memoria para versiones ni para la ley.

---

## 0. Resumen ejecutivo

Construimos una **plataforma SaaS multi-municipalidad de alertas urbanas casi en tiempo real**, partiendo de un demo de dashboard que ya gustó (mapa + heatmap + KPIs para Iquique). El objetivo aprobado es un **piloto real en Iquique** con arquitectura **multi-tenant** lista para sumar otras municipalidades.

Pilares:
- **Monolito modular** (no microservicios) en **monorepo**, con **Screaming Architecture** (las carpetas gritan el dominio municipal).
- **Cumplimiento por diseño** de la normativa chilena vigente (Leyes 21.719, 21.663, 21.180, 20.285), no como capa documental.
- **Seguridad senior**: RLS multi-tenant, cifrado en 3 capas, `argon2id`, bitácora inmutable, alineado a OWASP ASVS v5 / NIST SSDF / CISA.
- **PWA con offline real** orientada a digitadores y funcionarios en terreno, con foco en *utilidad real* y *no* en ruido de modales.
- **Stack TypeScript moderno** con versiones fijadas y verificadas.

---

## 1. Punto de partida — el demo

`iquique-monitor-v2.html` (1631 líneas, todo embebido) es un dashboard de monitoreo de eventos urbanos para Iquique:

- **Modelo plano del evento**: `id, fecha, hora, tipo, subtipo, lat/lng, zona, ubicacion, calles, descripcion, prioridad, estado, responsable, fuente, derivacion` + bloque vehículo (`tipo, patente, marca, color`) solo para tránsito.
- **8 tipos**: policial, emergencia (1520), tránsito, riña, vertedero, situación de calle, alumbrado, infraestructura.
- **6 estados**: pendiente → en_camino → en_progreso → finalizado / cancelado / derivado.
- **3 prioridades**: alta/media/baja (pesan en el heatmap).
- **Visualización**: Leaflet + heatmap + OpenStreetMap, KPIs con comparación de períodos, filtros, gráfico por hora, distribución por tipo, tablero de flujo, lista con fly-to.
- **Datos**: Google Sheet publicado como CSV, o datos de muestra. **Sin backend, auth, persistencia ni roles.**

El demo se **archiva tal cual en `DEMO/`** como referencia visual viva. Todo lo nuevo se construye fuera.

---

## 2. Decisiones fundacionales (aprobadas)

| Decisión | Elección |
|---|---|
| Naturaleza | Piloto real en Iquique → luego multi-tenant |
| Stack | Recomendación senior (TypeScript moderno), versiones verificadas |
| Residencia de datos | Región soberana en Chile |
| Punto de inicio | Fundaciones + identidad/multi-tenancy (SP-0 + SP-1) |
| Backend | NestJS como `apps/api` separado (real-time de larga vida + DDD modular) |
| ORM | Drizzle ORM (mejor ergonomía PostGIS + RLS), pin de versión exacta |
| Notificaciones | In-app (SSE) + Web Push + Email |
| Ley 21.180 | Expediente electrónico **completo** desde el inicio (SP-9) |

---

## 3. Arquitectura & Stack

### 3.1 Forma
**Monolito modular** con boundaries de dominio estrictos, **monorepo Turborepo**. Microservicios solo cuando se cumplan señales definidas de antemano (>~20 devs, módulo con 10× tráfico, compliance/escalado independiente). Candidatos a extraerse primero: `notificaciones`, `ingesta`.

**Screaming Architecture**: estructura orientada al dominio municipal. Frontend con **Feature-Sliced Design**; backend con **módulos DDD-ligero** (`domain/application/infrastructure`).

### 3.2 Stack (versiones verificadas jun-2026)

| Capa | Elección | Versión | Notas de seguridad / verificación |
|---|---|---|---|
| Monorepo | Turborepo | 2.x | Migrable a Nx si crece a >10 devs |
| Web/PWA | Next.js (App Router) | **≥16.2.x** | **≥16.2 parchea CVE-2025-29927** (bypass de middleware, CVSS 9.1) |
| UI | React / Tailwind / shadcn/ui / Radix | React 19.2, Tailwind v4 | shadcn soporta React 19 + Tailwind v4 |
| Mapa | MapLibre GL JS | v5.24.x | Vector tiles; v6 aún en pre-release. No Leaflet |
| PWA | Serwist (`@serwist/next`) | 9.5.11 | Sucesor de `next-pwa` (muerto). Caveat Turbopack (build `--webpack`) |
| Offline store | Dexie.js | 4.4.4 | Outbox/IndexedDB |
| Backend | NestJS | 11.x | Módulos + DI = monolito modular |
| Runtime | Node.js | 24 LTS | |
| DB | PostgreSQL + PostGIS | **18.4 / 3.6.2** | RLS, particionado, geo |
| ORM | Drizzle ORM | **1.0.0-rc.x** (pin exacto) | rc, no beta; 1.0 inminente. Mejor para PostGIS + RLS |
| Auth | Better Auth (self-hosted) | 1.6.x | Lucia **deprecada**, Auth.js solo-parches → Better Auth para proyecto nuevo. Plugin `organization` = multi-tenant |
| Hashing | `@node-rs/argon2` (argon2id) | — | m=19 MiB, t=2, p=1 (ASVS v5 / RFC 9106). Sin postinstall en CI |
| Validación | Zod | 4.x | Compartido web↔api en `packages/contracts` |
| Real-time | Postgres LISTEN/NOTIFY → SSE | — | Requiere proceso de larga vida (no serverless puro) |

> **Regla de seguridad crítica (CVE-2025-29927)**: en self-hosted, **no usar middleware de Next.js como única capa de autorización**; validar sesión/permisos también en el data layer y bloquear el header `x-middleware-subrequest` en el reverse proxy.

### 3.3 Hosting / residencia
Región soberana en Chile por tratarse de datos personales municipales: **GCP Santiago (`southamerica-west1`)** primaria, o **Azure Chile Central** (postura explícita sector público). **AWS Chile** llega a fines de 2026. Por el real-time de larga vida → **contenedores/VM** (GKE / Cloud Run gen2 con min-instances), no serverless puro. Backups, réplicas, KMS y logs **en territorio nacional**.

---

## 4. Roles & Multi-tenancy

### 4.1 Roles (por nivel de alcance)

| Rol | Nivel | Qué hace | MVP |
|---|---|---|---|
| `super_admin` | Plataforma | Gestiona tenants, config global | ✅ |
| `admin_municipal` | Tenant | Configura su municipio: usuarios, roles, departamentos, catálogos, retención | ✅ |
| `dpo` | Tenant | **Obligatorio por ley.** Bitácora, ARCO, brechas, RAT | ✅ |
| `supervisor` | Tenant | Control operativo total: reasigna, cierra/deriva, ve todos los deptos. | ✅ |
| `operador` (sala) | Tenant | Monitorea, despacha, actualiza estados | ✅ |
| `digitador` | Tenant | Ingresa/edita eventos | ✅ |
| `jefe_departamento` | Tenant + ABAC | Analítica/gestión acotada a su área | ✅ |
| `funcionario_terreno` | Tenant + ABAC | Cuadrilla en terreno (PWA/offline): ve asignado, actualiza estado, adjunta | ✅ |
| `consulta` | Tenant | Solo lectura (alcalde, concejal, directivo) | ✅ |
| `integracion` (service) | Tenant | API key acotada: ingesta automatizada | v2 |
| `ciudadano` | Público | Denuncia ciudadana | futuro (no bloqueado por el modelo) |

### 4.2 Autorización: RBAC + ABAC
- **RBAC** asigna el rol grueso. **ABAC** decide el contexto fino: *tenant + departamento + zona geográfica + clasificación del dato + finalidad*.
- **Permisos como código**, `deny-by-default`, decisiones centralizadas server-side, verificación a **nivel de objeto** (previene IDOR/BOLA — riesgo #1 OWASP 2025).
- `tenant_id` y atributos ABAC derivan de **la misma fuente de verdad** (token verificado), nunca de params del cliente.
- Arranca con capa de autorización tipada propia; actualizable a **Cedar/OPA**.

### 4.3 Aislamiento multi-tenant: DB compartida + RLS
- `FORCE ROW LEVEL SECURITY` en toda tabla con `tenant_id`; políticas con `USING` **y** `WITH CHECK`; rol de app **sin** `BYPASSRLS`/superusuario.
- `tenant_id` inyectado vía `SET LOCAL app.tenant_id` por transacción, en **un único middleware confiable**. Cuidado con pooling (PgBouncer transaction mode requiere `SET LOCAL` dentro de la misma transacción).
- **Defensa en profundidad**: `tenant_id` en PK/FK compuestas e índices; doble verificación en la app; **vistas materializadas por tenant** (las matviews NO heredan RLS — canal de fuga clásico).
- Para un municipio grande con exigencia de aislamiento contractual → opción de migrar ese tenant a **esquema-por-tenant** sin rehacer el modelo.

---

## 5. Modelo de datos & Seguridad

### 5.1 Entidades (por dominio)
- **Identidad & tenancy**: `municipalidad`, `departamento`, `usuario` (password_hash argon2id, MFA), `rol`, `permiso`, `usuario_rol`.
- **Operación / alertas**: `alerta` (geom `geometry(Point,4326)`, prioridad, estado, `version` para OCC, `idempotency_key`), `alerta_estado_historial` (**append-only**), `asignacion`, `recurso`, `vehiculo`, `adjunto`, `persona_involucrada` (titular — **aislado y cifrado**, clave para ARCO).
- **Catálogos por tenant**: `tipo_evento`, `subtipo_evento`, `fuente`, `zona`.
- **Cumplimiento**: `registro_actividad_tratamiento` (RAT), `solicitud_titular` (ARCO+), `consentimiento`, `brecha_seguridad`.
- **Auditoría**: `bitacora_auditoria` (**append-only + hash-chain**).

### 5.2 Clasificación de datos → cifrado de campo

| Clasificación | Ejemplos | Tratamiento |
|---|---|---|
| Común | zona, calles, tipo, estado, geom alerta | RLS + cifrado en reposo (disco) |
| Identificador | RUT, patente, nombre persona | **Cifrado de campo** AES-256-GCM + **blind index** (HMAC) para búsqueda exacta |
| Sensible | salud (SAMU), situación socioeconómica (DIDECO), DVIF | Cifrado de campo + acceso reforzado + base/consentimiento reforzado |
| NNA | datos de menores | Tratamiento reforzado + flag explícito |

> `descripcion` (texto libre) se trata como **potencialmente sensible** porque puede contener datos personales; la minimización empuja a estructurar datos en vez de volcar todo a texto libre.

### 5.3 Capas de seguridad (OWASP ASVS v5 / NIST SSDF)
1. **En reposo**: TDE/disco con **CMK del cliente en KMS**.
2. **A nivel de campo**: **envelope encryption** — KEK en KMS, **DEK por tenant** (cripto-aislamiento). Blind index (HMAC) para campos buscables.
3. **En tránsito**: TLS 1.3, `sslmode=verify-full` app↔PostgreSQL.
4. **Contraseñas**: `argon2id` (m=19 MiB, t=2, p=1). Nunca cifrado reversible ni hashes rápidos.
5. **Auditoría**: bitácora encadenada por hash; la app no puede borrar/editar logs (privilegios separados, ideal envío a SIEM).
6. **Secretos**: KMS/Vault, identidades de carga de trabajo (sin credenciales estáticas), rotación automática, escaneo de secretos en CI.
7. **Hardening**: rate limiting, CSP estricta con nonce (ajustada al stack de mapas), cabeceras, anti-CSRF + SameSite, queries parametrizadas, validación server-side allow-list.
8. **SDLC**: SAST/DAST/SCA + **SBOM por release** (OWASP 2025 A03 cadena de suministro), principios CISA Secure by Design (seguro por defecto).

### 5.4 Geo & rendimiento (objetivo sub-200ms en ventana caliente)
- **Índices**: GiST en `geom`; **BRIN** en `created_at`; B-tree compuesto `(tenant_id, estado, created_at DESC)`; índice **parcial** `WHERE estado IN (activos)`.
- **Particionado** de `alerta` por **RANGE mensual** (`pg_partman` + `pg_cron`) → partition pruning y drop barato del histórico frío.
- **KPIs/heatmap**: vistas materializadas **por tenant**, `REFRESH CONCURRENTLY`.
- **Mapa**: vector tiles dinámicos (`ST_AsMVT`) + clustering server-side (`ST_ClusterDBSCAN`) por zoom; no se envían puntos crudos.
- **Near-real-time**: trigger `AFTER INSERT` → `NOTIFY` (payload mínimo: id + tenant + bbox) → servicio `LISTEN` → **SSE filtrado por tenant**. Conexión dedicada para el listener.
- **Listas**: paginación **keyset/cursor** `(created_at, id)`, nunca `OFFSET` profundo.
- `geometry(Point,4326)` (no `geography`) para filtros del dashboard urbano; siempre `ST_DWithin`/`&&` para que el índice GiST se use.

---

## 6. Estructura de carpetas (Screaming Architecture)

```
plataforma-alertas/                 ← monorepo (Iquique = primer tenant)
├── apps/
│   ├── web/                        # Next.js 16 — cliente web + PWA (FSD)
│   │   ├── app/                    # SOLO routing; cero lógica de negocio
│   │   └── src/{app,widgets,features,entities,shared}/
│   └── api/                        # NestJS — monolito modular (1 módulo = 1 dominio)
│       └── src/modules/{tenancy,identidad,autorizacion,alertas,ingesta,
│                        tiempo-real,geo,cumplimiento,auditoria,notificaciones,expediente}/
├── packages/{contracts,db,auth,crypto,ui,config,observability}/
├── docs/{superpowers/specs,adr,cumplimiento,runbooks}/
├── DEMO/                           # demo original archivado
├── infra/                          # IaC (Terraform), Docker, CI/CD
├── AGENTS.md  CLAUDE.md            # convenciones (raíz + por dominio)
└── turbo.json  README.md
```

Reglas:
- **Boundaries por tooling**: ESLint `import/no-restricted-paths`; cada slice/módulo expone **solo su `index.ts`**.
- **NestJS DDD-ligero**: `domain/application/infrastructure` por módulo; **prohibido acceso cross-module a la BD**.
- Archivos ~300-400 líneas, responsabilidad única; naming consistente (`kebab-case`, `*.service.ts`, `*.repository.ts`, `*.schema.ts`); tests junto a la feature.
- `AGENTS.md` + `CLAUDE.md` por dominio: el conocimiento vive versionado.

---

## 7. Cumplimiento normativo → features

`cumplimiento` y `auditoria` son **módulos de primera clase desde el día 1**.

| Obligación (ley) | Feature | Módulo |
|---|---|---|
| Bases de licitud (21.719) | Cada finalidad etiquetada con su base (municipio: obligación legal / funciones públicas) | cumplimiento |
| Minimización / finalidad | Esquema sin campos de más; texto libre tratado como sensible | db |
| Derechos ARCO+ | Acceso, Rectificación, Supresión, Oposición, **Portabilidad** (export JSON/CSV), **Bloqueo** (suspender sin borrar). SLA 30 días | cumplimiento |
| Datos sensibles | Clasificación + cifrado + consentimiento explícito | crypto + cumplimiento |
| Deber de información | Aviso de privacidad en captura, contacto DPO, decisiones automatizadas | web + cumplimiento |
| Privacy by design | Cifrado ×3, MFA, retención con borrado/anonimización auto | crypto + identidad |
| Notificación de brechas (art. 14 quinquies) | Detección → registro → notificación APDP + comunicación a titulares | cumplimiento + auditoria |
| DPO obligatorio | Rol `dpo`, contacto publicado, enrutamiento ARCO/brechas | autorizacion |
| RAT | `registro_actividad_tratamiento` semiautomático | cumplimiento |
| EIPD/DPIA | Plantilla/registro para alto riesgo | docs/cumplimiento |
| Ciberseguridad / ANCI (21.663) | Encargado de Ciberseguridad + reporte incidentes (3h/24-72h/15d) | cumplimiento + observability |
| Transparencia (20.285) | Anonimización/tarjado de datos de terceros | cumplimiento |
| Gobierno digital (21.180) | **Expediente electrónico completo**: firma electrónica, notificación, sello de tiempo, accesibilidad, interoperabilidad | expediente (SP-9) |

**Precisiones verificadas (evitan multas):**
1. **El plazo de brecha NO es 72h.** La Ley 21.719 dice *"sin dilaciones indebidas"* (no fija número). Diseñamos con objetivo operativo 48-72h, sin asumir plazo legal numérico. Comunicación adicional a titulares cuando hay datos sensibles, menores de 14, o financieros.
2. **Dos reportes paralelos**: brecha de datos a **APDP** (21.719) y reporte de incidente de ciberseguridad a **ANCI/CSIRT** (21.663, escalera 3h/24-72h/15d) son **distintos**; el módulo modela ambos por separado.

**Sanciones** (justifican la inversión): hasta **20.000 UTM**, reincidencia hasta **4% de ingresos anuales**, suspensión del tratamiento hasta 30 días, Registro Nacional de Sanciones público.

---

## 8. PWA, Offline, Notificaciones & Retención

### 8.1 Filosofía de retención (para funcionarios, no consumer)
- **Imprescindible**: offline-first por defecto, cola de sync durable (nunca perder un dato), digitación rápida y confiable.
- **Útil con cuidado**: push de asignación/cambio de estado, opt-in, baja frecuencia.
- **Evitar**: banners de instalación agresivos, push de marketing, **modales de engagement**.
- **Modales — política mínima**: solo decisiones reales (resolución de conflicto, confirmaciones destructivas).
- **Push iOS**: solo funciona con **PWA instalada** ("Agregar a inicio") + solicitud nacida de *tap*. **Nunca pedir permiso al cargar** → patrón de **doble permiso**. Opt-out siempre visible.

### 8.2 Diseño técnico
- **Service worker**: Serwist 9.5.11. Caveat Next 16/Turbopack → build con `--webpack` o ruta `@serwist/turbopack`.
- **Estrategias de caché**: shell/navegación `NetworkFirst` + `/~offline`; API alertas `NetworkFirst` (TTL corto); tiles `CacheFirst` + `ExpirationPlugin`; assets `StaleWhileRevalidate`.
- **Digitación offline (Dexie 4.4.4)**: patrón **outbox** + escritura optimista. Background Sync API cubre **~78%** (sin Firefox/Safari/iOS) → fallback: flush en `online`, al abrir, `visibilitychange`, intervalo; verificar conectividad real (`navigator.onLine` miente).
- **Idempotencia**: **UUID v4** como `Idempotency-Key`; servidor deduplica.
- **Conflictos**: **last-write-wins por campo + concurrencia optimista (version/ETag) + bitácora**. UI manual solo para campos sensibles (estado/prioridad). **Nada de CRDTs** (sobreingeniería).
- **Mapas offline**: **PMTiles** — extracto por comuna (bbox Iquique, z≤14-15, ~2-50 MB) en **OPFS**; MapLibre v5.24 `addProtocol`.

### 8.3 Privacidad del dato cacheado (Ley 21.719)
- iOS borra storage tras **7 días** sin uso salvo PWA instalada → onboarding pide instalar + `navigator.storage.persist()`.
- **Cifrar dato personal sensible cacheado** (Web Crypto AES-GCM, clave derivada de sesión, no persistida), TTL corto, **purgar IndexedDB/Cache al cerrar sesión**.

### 8.4 Notificaciones
| Canal | Para qué | Permiso |
|---|---|---|
| In-app (SSE) | Feed/mapa en vivo | No requiere |
| Web Push | Solo urgente y accionable | Doble permiso + PWA instalada (iOS) |
| Email | Cumplimiento, resúmenes, escalamientos | Cuenta |

**Matriz de disparadores de push**: alta sin asignar → operador/supervisor; asignación a ti → terreno; SLA vencido → supervisor (email); derivación recibida → depto destino; ARCO/brecha → DPO (email); caída de ingesta → admin (email). Prioridad media/baja y cambios rutinarios → **solo feed in-app**.

**Reglas anti-fatiga**: quiet by default; preferencias granulares por rol; agrupación + throttling; consciente de turno/"no molestar"; push = best-effort (la fuente de verdad es la lista in-app al reconectar).

---

## 9. Descomposición en sub-proyectos

| SP | Sub-proyecto | Depende de |
|---|---|---|
| 0 | Fundaciones (monorepo, Screaming/FSD, tooling, CI, Docker, ADR, mover `DEMO/`) | — |
| 1 | Identidad & Multi-tenancy (tenancy+RLS, Better Auth, 10 roles RBAC+ABAC, `db`+`crypto`+`auditoria` base) | 0 |
| 2 | Datos de alertas & catálogos (esquema, persona cifrada, particionado, seeds del demo) | 1 |
| 3 | Dominio de alertas & ingesta (CRUD digitador, workflow, asignación, adjuntos, API+OpenAPI) | 2 |
| 4 | Tiempo real & Geo (LISTEN/NOTIFY→SSE, MVT, clustering, matviews) | 3 |
| 5 | Dashboard (evolución del demo: MapLibre, KPIs, filtros, feed en vivo) | 4 |
| 6 | PWA & Offline (Serwist, Dexie outbox, sync/conflictos, PMTiles) | 5 |
| 7 | Notificaciones (in-app + Web Push + Email) | 4 |
| 8 | Cumplimiento 21.719 (ARCO, brechas dual, RAT, anonimización, retención) | 1 |
| 9 | Expediente electrónico 21.180 (procedimiento, firma, notificación, sello, interoperabilidad) | 3 |
| 10 | Endurecimiento & despliegue (ASVS, CSP, rate limit, KMS, SIEM, SBOM, IaC, pen-test) | todos |

---

## 10. Primer entregable — SP-0 + SP-1 (alcance detallado)

### Entregables
1. **Monorepo Turborepo** con `apps/web` + `apps/api` (esqueletos con boundaries), `packages/{contracts,db,auth,crypto,config,observability}`, `DEMO/` archivado, CI verde.
2. **Multi-tenancy real** con RLS de PostgreSQL.
3. **Auth (Better Auth)** + los **10 roles** + autorización RBAC+ABAC `deny-by-default`.
4. **`crypto`** (argon2id + scaffolding envelope encryption) y **`auditoria`** (bitácora hash-chain) operativos.
5. **Migraciones Drizzle** + seed del tenant Iquique y un usuario `admin_municipal`.
6. **Documentación viva**: ADRs de las decisiones de hoy, `AGENTS.md`/`CLAUDE.md`, este spec.

### Criterios de aceptación
- [ ] `turbo build` y `turbo lint` verdes en CI; boundaries de import fallan el build si se violan.
- [ ] Test automatizado que demuestra **aislamiento de tenant**: el tenant A no puede leer ni escribir filas del tenant B (vía RLS, con rol de app sin BYPASSRLS).
- [ ] Login funcional con Better Auth; sesión inyecta `tenant_id` y rol al contexto vía `SET LOCAL`.
- [ ] Autorización `deny-by-default`: un rol sin permiso recibe 403; verificación a nivel de objeto.
- [ ] `argon2id` con parámetros ASVS verificables; ninguna contraseña en texto/cifrado reversible.
- [ ] Bitácora `append-only`: un intento de UPDATE/DELETE sobre `bitacora_auditoria` falla; cadena de hash válida.
- [ ] Migraciones reproducibles desde cero; seed crea Iquique + admin.
- [ ] ADRs escritos para: stack, backend separado, ORM, residencia, RLS multi-tenant.

### Fuera de alcance del primer entregable
Dominio de alertas, dashboard, PWA, notificaciones, ARCO completo, expediente electrónico (sus propios SP).

---

## 11. Riesgos y dependencias externas

| Riesgo / dependencia | Afecta | Mitigación |
|---|---|---|
| Registro **Clave Única**, proveedor de **firma electrónica avanzada**, interoperabilidad del Estado | SP-9 | Gestionar convenios temprano; no bloquea SP-0/SP-1 |
| Cuenta cloud región Chile + **KMS** | SP-0/infra | Decidir GCP Santiago vs Azure Chile Central antes de desplegar |
| Convenios **Carabineros/SAMU** (sin API pública) | SP-3/futuro | Ingesta manual (digitador) primero; integración tras convenio |
| Drizzle en **rc** (posibles breaking changes) | transversal | Pin de versión exacta; revisar changelog en cada bump |
| `pg_ivm` no disponible en managed | SP-4 | Usar `REFRESH CONCURRENTLY` o agregados por trigger/job |
| Texto definitivo de artículos 21.719 / reglamentos APDP pendientes | cumplimiento | Validar articulado con BCN y normas técnicas antes de congelar requisitos de producto |

---

## Apéndice A — Investigación verificada (resumen y fuentes)

> Investigado con búsqueda web + context7 y **verificado adversarialmente** (jun-2026). Confianza: alta salvo indicación.

### A.1 Legal (verdict: **confirmado**)
- **Ley 21.719**: publicada 13-dic-2024, **vigencia plena 01-dic-2026**; reescribe la 19.628; crea la **APDP**; multas leve/grave/gravísima 5.000/10.000/20.000 UTM; reincidencia 2%-4% ingresos. Fuente: BCN idNorma=1209272 + fuentes secundarias convergentes.
- **Brechas (art. 14 quinquies)**: "sin dilaciones indebidas", **sin plazo numérico** (mucha literatura dice erróneamente 72h copiando el RGPD).
- **DPO obligatorio** para órganos públicos (municipios). Derechos ARCO+ incluyen **portabilidad** y **bloqueo** (novedades).
- **Ley 21.663 + ANCI**: aplica a municipios; Encargado de Ciberseguridad; reporte CSIRT 3h/24-72h/15d. Vigencia operativa 01-mar-2025.
- **Ley 21.180** (Transformación Digital del Estado): expediente electrónico, interoperabilidad, firma; gradualidad hasta 31-dic-2027.
- **Ley 20.285** (Transparencia): anonimización/tarjado de datos de terceros; test de interés público.

### A.2 Stack (verdict: **parcialmente correcto** — versiones corregidas a jun-2026)
PostgreSQL 18.4 (publicado 14-may-2026) + PostGIS 3.6.2; Next.js 16.2.x (parchea CVE-2025-29927); React 19.2.7; Node 24 LTS; Drizzle 1.0.0-rc.4 (no beta); Better Auth 1.6.23; Prisma 7.8.x; Lucia deprecada; Auth.js solo-parches; Tailwind v4 + shadcn/ui; MapLibre 5.24.0; Serwist 9.5.11; Dexie 4.4.4; Zod 4; `@node-rs/argon2`; Turborepo 2.x. **Nota**: PostgreSQL 19 en beta (GA sep/oct-2026); PostgreSQL 14 EOL 12-nov-2026 (no usar en nuevos).

### A.3 Arquitectura
Screaming Architecture + Feature-Sliced Design (frontend) + monolito modular NestJS (backend); Turborepo para equipo reducido; boundaries por ESLint; `AGENTS.md`/`CLAUDE.md` para trabajo con IA.

### A.4 Seguridad
OWASP ASVS v5 / Top 10:2025 / NIST SSDF / CISA Secure by Design. RLS forzada, envelope encryption con DEK por tenant, TLS verify-full, argon2id, bitácora inmutable, RBAC+ABAC, residencia Chile.

### A.5 Geo-performance
PostGIS GiST + BRIN + índices parciales; particionado RANGE mensual (pg_partman); matviews por tenant; `ST_AsMVT` + `ST_ClusterDBSCAN`; LISTEN/NOTIFY→SSE; keyset pagination.

### A.6 PWA/Offline
Serwist 9.5.11; Dexie 4.4.4 outbox; Background Sync ~78% con fallbacks; idempotencia UUID v4; conflictos field-level LWW + OCC (no CRDTs); PMTiles + OPFS para mapas offline; Safari evicta storage a 7 días salvo PWA instalada; cifrar caché sensible (Web Crypto AES-GCM).
