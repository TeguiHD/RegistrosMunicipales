# Estado del proyecto y hoja de ruta — Custodia Vehicular (Corral Municipal)

| Campo | Valor |
|---|---|
| **Fecha** | 2026-07-19 |
| **Repo** | https://github.com/TeguiHD/RegistrosMunicipales |
| **Rama principal** | `master` |
| **Fase en curso** | SP-CV Fase 2a (Fundación de API) — planificada, sin ejecutar |
| **Documento de diseño canónico** | `docs/superpowers/specs/2026-07-19-custodia-vehicular-corral-design.md` |

> **REGLA DE DISEÑO INNEGOCIABLE:** el producto debe seguir **fielmente** el **DEMO** (lenguaje visual) y la **APP MOBIL** del cliente (funcionalidad y flujos). Ver §6. Toda UI nueva se construye con los tokens del DEMO y replicando las pantallas/flujos de la app del cliente, reescritos de forma segura.

---

## 1. Qué es el proyecto (contexto rápido)

Plataforma SaaS multi-municipalidad de alertas urbanas para Chile (piloto Iquique), construida como monolito modular en monorepo (Turborepo), con cumplimiento de la **Ley 21.719** por diseño. Sobre esa base, el cliente aportó un **dominio de primera clase nuevo**: la **Custodia Vehicular / Corral Municipal** (Dirección de Tránsito de Iquique), que gestiona el ciclo de vida de vehículos retenidos: ingreso → custodia → alerta de plazo de remate → pago de arancel → entrega o remate/subasta.

Stack: NestJS 11 (API) · Next.js 16 + PWA (web) · Drizzle ORM rc.4 + PostgreSQL 18/PostGIS · better-auth · argon2id + cifrado de campo AES-256-GCM · TypeScript.

---

## 2. Lo que hizo tu compañero (base previa, ya en `master`)

Tu compañero (**TeguiHD**) construyó las **fundaciones** — son implementaciones **más antiguas y más acotadas** que sirven de cimiento. Todo esto ya está mergeado en `master`:

- **SP-0 Fundaciones**: monorepo pnpm+Turborepo, esqueletos `apps/{web,api}` + `packages/{db,auth,crypto,contracts,config}`, tooling (ESLint boundaries, Vitest), Docker/Podman con Postgres 18/PostGIS, CI GitHub Actions, y el **DEMO archivado** en `DEMO/`.
- **SP-1 Identidad & Multi-tenancy** (PR #1): better-auth con los 10 roles (RBAC/ABAC), **multitenancy con RLS forzada** (rol `app_role` sin BYPASSRLS + `withTenant`), `crypto` (argon2id, cifrado de campo, blind index), **auditoría hash-chain append-only** (primitivas), y un **dashboard de monitoreo** como *mockup* (widget FSD con datos hardcodeados).

**Limitaciones de esa base (que ahora estamos superando):** el dashboard era solo visual; **no existía ningún dominio de negocio** (ni vehículos, ni corral); RBAC/ABAC y auditoría estaban definidos pero **sin cablear a HTTP**; `registrar()` de auditoría no persistía; quedaron "deudas" registradas (canonicalización de RUT, `unique` en member, guard de `NODE_ENV`, etc.).

**En una frase:** el compañero dejó los cimientos (identidad, seguridad, multitenancy); nosotros estamos construyendo encima el **edificio del negocio** (el corral vehicular real), que es **bastante más de lo que había considerado** la base previa.

---

## 3. Lo que hemos hecho nosotros (esta iteración)

Trabajo dirigido por diseño (brainstorming → spec → plan → ejecución TDD con revisión por subagentes):

1. **Análisis de los tres insumos del cliente** (DEMO, APP MOBIL, BBDD de 9.543 registros) + mapa del código existente.
2. **Spec de diseño de la Custodia Vehicular** (dominio, seguridad/compliance, roles, UI, ETL, alcance) — `docs/superpowers/specs/2026-07-19-custodia-vehicular-corral-design.md`.
3. **Fase 1 (Datos, validación y contratos) — EJECUTADA Y MERGEADA A `master`:**
   - `packages/contracts`: validación de **RUT** (dígito verificador módulo 11) + **patente chilena** + **enum/máquina de estados** + **DTOs Zod**.
   - `packages/db`: **16 tablas nuevas** del corral con **RLS forzada por tenant** (catálogos, `custodia`, historial append-only, satélites `propietario`/`pago`/`entrega`/`adjunto`, `remate`/`remate_item`). **PII siempre cifrada** (columnas `*_cifrado` + `*_bidx`, nunca en claro). SQL de RLS `9003`–`9007` + `ci.yml` actualizado.
   - Verificación: `turbo test` **9/9 verde** (contracts 32/32, db 20/20, api 12/12). Revisión final con 0 Critical.
4. **Fase 2a (Fundación de API) — PLANIFICADA** (rama `sp-cv-2-api-custodia`, plan escrito): guard de sesión→tenant, provider `app_role`, autorización deny-by-default cableada, `registrar()` de auditoría persistente, endpoint protegido con e2e.

Dato de calidad: durante la ejecución de la Fase 1, los subagentes de revisión cazaron **4 defectos reales del propio plan** (RUT de ejemplo con DV inválido, API de Zod 4, bug que reseteaba el estado, test append-only que necesitaba dos capas) — todos corregidos y verificados.

---

## 4. Qué se subió al repo (y qué no)

| Artefacto | Estado en el repo |
|---|---|
| SP-0 + SP-1 (base del compañero) | ✅ en `master` (PR #1) |
| **SP-CV Fase 1** (contracts + esquema BD del corral) | ✅ **en `master`** — PR **#2** mergeado (`fca6dc1`) |
| Spec de diseño Custodia Vehicular | ✅ en `master` (parte del PR #2) |
| Plan Fase 1 | ✅ en `master` |
| **Plan Fase 2a** | 🟡 commiteado **solo localmente** en la rama `sp-cv-2-api-custodia` (aún **sin push**) |
| `DEMO/` (referencia visual) | ✅ en `master` (archivado desde SP-0) |
| `APP MOBIL/` (diseño mobile del cliente) | ⚠️ **local, untracked — NO subido** (insumo de trabajo) |
| `BBDD autos/` (Excel histórico 8 MB) | ⚠️ **local, untracked — NO subido** (dato personal + tamaño) |

> **Nota de colaboración:** `master` no fue tocado por el compañero desde que ramificamos, así que el merge de la Fase 1 fue limpio. La Fase 2 vive en su rama; cuando se ejecute, irá por PR (como PR #1/#2).
>
> **Sobre `APP MOBIL/` y `BBDD autos/`:** son insumos del cliente; contienen **datos personales** (RUT/nombres) y un archivo de 8 MB. Se mantienen fuera del control de versiones a propósito. Si el compañero los necesita, compartirlos por un canal seguro, no por el repo.

---

## 5. Los insumos del cliente (demos y BBDD)

- **`DEMO/iquique-monitor-v2.html`** — dashboard de monitoreo urbano que al cliente le gustó. Es la **referencia visual canónica**: fondo crema cálido + acento casi-negro, **IBM Plex Sans/Mono**, badges tipo píldora, colores semánticos por tipo/estado, layout KPIs → filtros → mapa+sidebar → analítica. Claro + oscuro automático.
- **`APP MOBIL/actualizaci_n_de_ficha_de_veh_culo.tsx`** — prototipo React del cliente ("Patio Custodia Smart V5"): app **mobile del inspector** (cámara, evidencias) + **consola de escritorio** (tabla, pagos, entrega, estadísticas, CSV, **acta A4 imprimible con firmas**). Ficha de **~22 campos**, 8 catálogos, **3 estados** operativos + regla de **30 días** para remate. (Trae prácticas inseguras — API key de IA en el cliente, PII en localStorage — que reimplementamos de forma segura.)
- **`BBDD autos/BASE DATOS PATIO AUTOS...xlsx`** — base real: **9.543 registros** (hoja `ORDENADO`), 13 años (2013–2026), clave `N° INGRESO`. Cubre el ciclo completo: solo ~727 están hoy físicamente en el corral; el resto ya salió (2.790 entregados, 163 rematados, etc.). Incluye propietarios con RUT (dato sensible), grúas, tribunales, documentos legales, remates y devolución de placas. Calidad dispar (vocabularios con cientos de variantes, fechas corruptas) → requiere ETL de saneamiento.

---

## 6. ⭐ Fidelidad al DEMO y a la APP MOBIL (regla de diseño)

Esta es la instrucción central del cliente y **ya está incorporada en el spec y los planes**:

- **Funcionalidad y flujos = APP MOBIL.** Replicamos fielmente: ficha de vehículo mobile-first + bottom-nav (inspector), consola de escritorio con tabla (administración), pago de arancel, entrega, **acta A4 imprimible con firmas**, estadísticas, búsqueda/filtros, ciclo de estados con la regla de 30 días.
- **Lenguaje visual = DEMO.** Se reskin toda esa funcionalidad con los **tokens del DEMO** (IBM Plex, crema + casi-negro, píldoras, radios 6/8/12, overlines en mayúsculas, colores semánticos por estado), extraídos a `packages/ui`.
- **Reimplementación segura:** sin API keys en el cliente, PII cifrada, validación de RUT/patente, cero envío de datos personales a terceros.
- **Dónde se materializa:** principalmente en la **Fase 4 (PWA web)**; el modelo de datos (Fase 1) y la API (Fase 2) ya están hechos/planificados para soportar exactamente esos campos, catálogos, estados y flujos.

> Recordatorio permanente para cualquiera que retome el trabajo: **antes de construir UI, mirar `DEMO/` (estilo) y `APP MOBIL/` (funcionalidad) y seguirlos fielmente.**

---

## 7. Lo que queda pendiente (hoja de ruta)

### Inmediato
- **Ejecutar Fase 2a** (plan escrito): fundación de API — sesión→tenant, `app_role`, autorización deny-by-default, auditoría persistente, endpoint protegido con e2e.
- **Escribir y ejecutar Fase 2b** (dominio de custodia): CRUD de la ficha (con cifrado real de PII + búsqueda por blind index), máquina de estados + historial, pago, entrega, **job de la regla de 30 días**, adjuntos (StoragePort).

### Fases siguientes del sub-proyecto Custodia Vehicular
| Fase | Contenido | Estado |
|---|---|---|
| **1** | Datos, validación, contratos | ✅ hecha (en master) |
| **2a** | Fundación de API | 🟡 planificada |
| **2b** | Dominio de custodia (CRUD, estados, pago, entrega, 30 días, adjuntos) | ⬜ por planificar |
| **3** | Remate/subasta + enlace con alerta de tránsito | ⬜ |
| **4** | **PWA web** (ficha mobile + consola + acta A4 + estadísticas) — **look DEMO + funcionalidad APP MOBIL** | ⬜ |
| **5** | **ETL de migración** de la BBDD histórica (9.543 registros) | ⬜ |

### Diferidos (decididos, con dueño futuro)
- **IA** (OCR de patente/ficha, copiloto legal): SP posterior, con proveedor y base legal definidos (no exponer PII a terceros).
- **Offline real** (Dexie outbox, sync, conflictos): *fast-follow* inmediato tras la Fase 4.
- **ARCO+ completo** (derechos del titular): SP-8 (módulo cumplimiento).
- **Devolución de placas** como flujo: solo se modela el estado `dev_placa` por ahora.
- **`crearCustodiaSchema`**: forzar `estadoActual='ingresado'` al crear (ruta de ingesta aparte para el ETL) — resolver al hacer el handler de create en 2b.
- **FKs compuestas** `(tenant_id, id)` en el dominio; test de paridad enum↔CHECK de BD.
- **Notificaciones push** y **firma electrónica avanzada** del acta: SP-9.

### Bloqueos / dependencias externas
- **GitHub Actions bloqueado por billing** → el CI **no corre**; la verificación se hace localmente con evidencia (como en SP-1). Resolver en la config de billing de la cuenta y relanzar los runs.
- **Object storage + KMS en región Chile** (para adjuntos y cifrado en prod): decidir GCP Santiago vs Azure Chile Central antes de desplegar; en dev se usa almacenamiento local cifrado.
- **Convenios** (Carabineros/SAMU, Clave Única, firma avanzada): no bloquean el corral; se gestionan aparte.

---

## 8. Cómo retomar (para ti o tu compañero)

1. Leer el **spec** (`docs/superpowers/specs/2026-07-19-custodia-vehicular-corral-design.md`) y el **plan de la fase** correspondiente en `docs/superpowers/plans/`.
2. Revisar el **ledger de progreso** en `.superpowers/sdd/progress.md` (registro tarea por tarea, decisiones y pendientes).
3. Levantar la BD: contenedor Podman `alertas-postgres` (`export DOCKER_HOST=unix:///run/user/1000/podman/podman.sock`; `podman start alertas-postgres`).
4. Verificar verde: `pnpm turbo run test` (y `build lint typecheck`).
5. **Antes de tocar UI: seguir `DEMO/` + `APP MOBIL/`** (§6).
