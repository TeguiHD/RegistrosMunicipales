# Custodia Vehicular (Corral Municipal) — Documento de Diseño

| Campo | Valor |
|---|---|
| **Fecha** | 2026-07-19 |
| **Estado** | Aprobado (diseño) — pendiente de revisión final del usuario |
| **Autor** | Equipo + Claude (Opus 4.8) |
| **Alcance del doc** | Spec del sub-proyecto **SP-CV · Custodia Vehicular**, sobre la plataforma existente (SP-0 + SP-1 cerrados) |
| **Working name** | `custodia-vehicular` (Corral Municipal de Iquique = primer caso) |
| **Depende de** | SP-1 (identidad, tenancy/RLS, crypto, auditoría) — ya en `master` |
| **Documento maestro** | `docs/superpowers/specs/2026-06-29-plataforma-alertas-municipales-design.md` |

> Este spec **extiende** la arquitectura maestra; no la reemplaza. Reutiliza identidad, multi-tenancy con RLS, `packages/crypto` y la bitácora de auditoría ya construidas en SP-1. Todas las afirmaciones de normativa siguen la línea verificada del doc maestro (Ley 21.719 vigente 01-dic-2026, sin plazo numérico de brecha, doble reporte APDP/ANCI).

---

## 0. Resumen ejecutivo

El cliente (Dirección de Tránsito y Transporte Público de la I. Municipalidad de Iquique) opera un **corralón / patio de custodia vehicular**: retiene vehículos de la vía pública por infracciones o abandono, los custodia, y los libera por entrega al propietario (previo pago de arancel) o los envía a remate tras el plazo legal. Aportó tres insumos:

1. **App mobile del cliente** (`APP MOBIL/actualizaci_n_de_ficha_de_veh_culo (1).tsx`): prototipo React "Patio Custodia Smart V5" con la funcionalidad y el diseño que espera (ficha de vehículo, consola administrativa, acta imprimible).
2. **BBDD histórica real** (`BBDD autos/BASE DATOS PATIO AUTOS ACTUALIZADO.xlsx`): **9.543 registros** (hoja `ORDENADO`), 13 años de historia (2013–2026), que abarca el ciclo completo de custodia, no solo lo que está hoy en el patio.
3. **DEMO** (`DEMO/iquique-monitor-v2.html`): el lenguaje visual canónico aprobado.

Este sub-proyecto construye el **dominio de Custodia Vehicular** como módulo de primera clase de la plataforma. En el doc maestro `vehiculo` figuraba como una entidad menor colgada de `alerta`; la realidad operativa (datos reales + app dedicada + un departamento que lo opera) lo eleva a **dominio propio**.

**Reprioritización (replan):** este SP pasa a ser el **próximo entregable**, por delante del "SP-2 · Datos de alertas & catálogos" genérico del plan maestro. El dashboard genérico de alertas (`monitoring-dashboard`) queda como **mockup/demo** por ahora; el vertical de alertas genérico se difiere. Decisión del usuario (2026-07-19).

---

## 1. Decisiones aprobadas (2026-07-19)

| # | Decisión | Elección | Implicancia |
|---|---|---|---|
| 1 | Encaje con el plan | **Custodia Vehicular como próximo SP**, integrado a la plataforma existente | Reusa SP-1; difiere el vertical de alertas genérico |
| 2 | Fidelidad | **Funcionalidad/flujos del cliente + lenguaje visual del DEMO + reimplementación segura** | Fidelidad a la intención, no al CSS ni a las prácticas inseguras del prototipo |
| 3 | Funciones IA (Gemini) | **Diferir toda la IA**; primero el núcleo operativo sólido | Sin egress de PII/fotos a terceros; OCR/copiloto = SP posterior con proveedor y base legal |
| 4 | Migración histórica | **Sí, con ETL de saneamiento en este SP** | Consolidar `ORDENADO`+`RESPALDO`+`Hoja1` por `N° INGRESO`, normalizar vocabularios, sanear fechas/PII |
| 5 | Offline | **PWA instalable ahora + offline de ingreso como fast-follow** | No infla este SP; la cola outbox (Dexie) es incremento inmediato posterior |
| 6 | Módulos incluidos | Núcleo **+ remate/subasta (con PII) + estadísticas/tablero + enlace con alerta de tránsito** | *Devolución de placas* solo como estado, no como flujo |

---

## 2. Punto de partida — los insumos del cliente

### 2.1 App mobile (qué conservamos y qué corregimos)

El prototipo es una pantalla dual: mockup de teléfono (inspector en terreno) + consola de escritorio (administración). **Conservamos** su funcionalidad y flujos: ficha de vehículo (~22 campos + 8 catálogos), cámara/evidencias, ciclo de estados, pago de arancel, entrega, acta A4 imprimible con firmas, estadísticas, export CSV, búsqueda y filtros avanzados.

**Corregimos** (reimplementación segura), porque el prototipo es inaceptable para producción:

| Problema del prototipo | Corrección en este SP |
|---|---|
| API key de Gemini expuesta en el cliente | IA diferida; cuando exista, va por backend |
| PII (RUT, nombre, foto, patente) en `localStorage` sin cifrar | Cifrado de campo + object storage cifrado en Chile |
| Sin validación de RUT ni de patente | Validación server-side (DV de RUT, formato patente chilena) |
| Modelos de IA de nombre dudoso (`gemini-3-flash-preview`) | N/A (IA diferida) |
| Transición a "Apto para Remate" solo como alerta manual | Transición automática por job + registro en historial |
| Estado libre entre cualquier par | Transiciones validadas en el dominio |
| Adjuntos en base64 dentro del cliente | Object storage cifrado con `storage_ref` en la DB |

### 2.2 BBDD histórica (la realidad de los datos)

- Hoja canónica `ORDENADO`: 9.543 filas; PK real **`N° INGRESO`** (folio correlativo, la patente **no** es identificador fiable: 758 `NO`, 187 `SIN PPU`).
- `ESTADO ACTUAL`: `ENTREGADO` 2.790 · `CORRAL` 727 · `REMATADO` 163 · `DEV. PLACA` 123 · `SUBASTA` 72. → Solo ~727 están hoy físicamente en el patio; el resto es histórico de salidas.
- Entidades que aparecen: vehículo, ingreso/custodia, salida/entrega, **propietario (RUT+nombre)** en hojas de remate, grúa, entidad de origen, tribunal/fiscalía, documento legal, remate y devolución de placas.
- Calidad: vocabularios sin control (hasta **221 variantes** de un mismo valor en `RESPALDO`), fechas corruptas (1900, 3019), columnas muy vacías, hojas de trabajo sin encabezado. → Exige catálogos + ETL de saneamiento.

### 2.3 DEMO (lenguaje visual canónico)

Tokens en `:root` (HSL), claro por defecto + oscuro automático. **IBM Plex Sans / Mono**, acento **casi-negro cálido** (`hsl(20 14% 10%)`) sobre fondo crema, badges tipo **píldora** (9999px), radios 6/8/12, **overlines en mayúsculas** con tracking, `tabular-nums` en métricas, colores **semánticos por tipo/estado**. Layout de dashboard: topbar → KPIs → filtros → contenido → analítica. Se replica fielmente.

---

## 3. Modelo de dominio

**Enfoque elegido: híbrido (episodio de custodia como espina + PII aislada + catálogos + historial append-only).** Descartados: event-sourcing puro (sobreingeniería, filtros caros) y ficha plana estilo Excel (mala separación de PII y de reingresos).

Dominio nuevo **`custodia-vehicular`**. Todas las tablas llevan `tenant_id` con **RLS forzada** (mismo patrón que `departamento` y `bitacora_auditoria` de SP-1).

### 3.1 Entidades

| Entidad | Rol | Campos clave | Seguridad |
|---|---|---|---|
| **`custodia`** | Espina: 1 fila por episodio de ingreso (`N° INGRESO`) | `n_ingreso` (único/tenant), `fecha_ingreso`, snapshot vehículo (`patente`, `tipo_id`, `marca_id`, `modelo_id`, `color_id`, `anio`, `con_llave`), `n_motor`, `n_chasis`, `entidad_origen_id`, `grua_id`, `traslado_por`, `juzgado_fiscalia_id`, `acta_numero`, `parte_citacion`, `motivo_id`, `ubicacion_patio`, `estado_actual`, `observaciones`, `fecha_entrega`, `alerta_id?`, `version` (OCC), `idempotency_key`, `created_at` | `patente`/`n_motor`/`n_chasis` cifrados + blind index; `observaciones` cifrado; `estado_actual` denormalizado para filtros |
| **`custodia_estado_historial`** | Historial del ciclo (append-only) | `custodia_id`, `estado`, `motivo`, `actor_id`, `created_at` | Append-only (GRANT solo SELECT/INSERT + trigger, como la bitácora) |
| **`propietario`** | Titular (PII), solo en entrega/remate | `custodia_id`, `nombre`, `rut` (canonicalizado) | Cifrado + blind index; acceso reforzado; aviso de privacidad |
| **`pago_arancel`** | Pago para liberar | `custodia_id`, `numero_comprobante`, `fecha_pago`, `monto?` | — |
| **`entrega`** | Salida al propietario | `custodia_id`, `fecha`, `receptor_nombre`, `receptor_rut`, `acta_ref` | Receptor cifrado |
| **`remate`** | La subasta | `nombre`, `decreto`, `fecha`, `tribunal` | — |
| **`remate_item`** | Vehículos en una subasta | `remate_id`, `custodia_id`, `n_orden`, `propietario_id` | PII vía `propietario` |
| **`adjunto`** | Evidencias (fotos/PDF) | `custodia_id`, `tipo`, `storage_ref`, `hash`, `created_at` | Object storage en Chile, cifrado; NO base64 en DB |
| **Catálogos** (por tenant) | Absorben vocabularios sucios | `tipo_vehiculo`, `marca`, `modelo`(→`marca`), `color`, `grua`, `entidad_origen`, `juzgado_fiscalia`, `motivo_retencion`, `traslado_por` | — |

> Los **estados** (`ingresado`, `apto_remate`, `entregado`, `rematado`, `dev_placa`, `subasta`) son un **enum canónico del dominio**, no un catálogo por-tenant: la máquina de estados (§3.2) depende de ellos. El **umbral de días** para `apto_remate` sí es configurable por tenant.

### 3.2 Reglas de modelado (calzan con la realidad)

- **PK = `n_ingreso`**, no la patente (placeholders y reingresos). El "historial del vehículo" se arma por blind-index de patente cuando es válida.
- **Reingresos**: la espina es el *episodio*, no el vehículo. Un vehículo puede tener varias `custodia`.
- **Estados canónicos** (con colores semánticos estilo DEMO): `ingresado`, `apto_remate`, `entregado`, `rematado`, `dev_placa`, `subasta`.
- **Regla de 30 días**: transición automática `ingresado → apto_remate` vía job programado (registra la transición en el historial), con el umbral como **catálogo configurable** (permite plazos distintos por causal a futuro).
- **Enlace con alerta**: `custodia.alerta_id` opcional (retiro por mal estacionamiento → ingreso al corral).
- **Máquina de estados** (transiciones válidas, no libre):
  - `ingresado → apto_remate | entregado | dev_placa`
  - `apto_remate → subasta | entregado | dev_placa`
  - `subasta → rematado | entregado`
  - `entregado`, `rematado`, `dev_placa` = terminales.

---

## 4. Arquitectura (Screaming Architecture, reusando SP-1)

- **Backend**: `apps/api/src/modules/custodia-vehicular/` (DDD-ligero `domain/application/infrastructure`), con submódulo `remate`. Se **cablea por fin** `AutorizacionService` (deny-by-default, object-level) y `AuditoriaService.registrar()` a los controllers. Acceso a datos siempre vía `withTenant` (rol `app_role` sin BYPASSRLS).
- **Frontend** (Feature-Sliced Design, `apps/web/src/`):
  - `entities/custodia`
  - `features/{ingreso-vehiculo, cambiar-estado, registrar-pago, registrar-entrega, remate, buscar-custodia}`
  - `widgets/{consola-custodia (desktop, tabla), ficha-vehiculo (mobile), estadisticas-corral, acta-impresion}`
  - rutas en `app/`.
- **Contratos**: se llena `packages/contracts` (hoy stub vacío) con los DTOs Zod compartidos web↔api.
- **DB**: `packages/db/src/schema/custodia-*.ts` + migraciones Drizzle + SQL de RLS/append-only (`9003_*`, siguiendo el patrón de `9001`/`9002`).
- **UI compartida**: se extraen los tokens del DEMO a `packages/ui`.
- **ETL**: herramienta idempotente (script en `packages/db` o `apps/api`), lee el `.xlsx`, normaliza y carga cifrando PII.

---

## 5. Seguridad y cumplimiento (Ley 21.719, OWASP ASVS v5 / NIST SSDF / CISA)

### 5.1 Clasificación → cifrado (reusa `packages/crypto`)

| Dato | Clasificación | Tratamiento |
|---|---|---|
| `patente`, `n_motor`, `n_chasis` | Identificador | AES-256-GCM + blind index (búsqueda exacta) |
| `rut`, `nombre` (propietario/receptor) | Identificador (persona) | Cifrado + blind index; **RUT canonicalizado** antes de indexar; acceso reforzado |
| `observaciones` | Potencialmente sensible | Cifrado en reposo; minimización |
| Adjuntos (fotos/PDF) | Evidencia con posible PII | Object storage en Chile, cifrado; validación tipo/tamaño |

**Tradeoff explícito:** con `patente`/`rut` cifradas, la búsqueda es **exacta** (por blind index), no por prefijo. Cubre el uso real del corral (se conoce la patente/RUT completos). La búsqueda parcial rica opera sobre campos no-PII (marca, modelo, tipo, color, estado, fechas, folio). Búsqueda parcial de patente = **fuera de alcance** (evita filtrar PII).

### 5.2 Otras capas

- **RLS forzada** en todas las tablas nuevas; `tenant_id` en PK/FK compuestas; siempre vía `withTenant`.
- **Validación server-side**: RUT con dígito verificador; patente chilena (`ABCD12` / `AB1234`); fechas; allow-list.
- **OCC** (`version`) para edición concurrente; `idempotency_key` (prepara el ingreso offline futuro).
- **Cero egress a terceros** (sin IA), coherente con residencia de datos en Chile.
- **Auditoría**: cada cambio de estado / pago / entrega / **acceso a PII** → `bitacora_auditoria` (hash-chain append-only).

### 5.3 Cumplimiento por diseño

- **Base de licitud**: función pública municipal / obligación legal (la custodia y el remate están normados — Ley 18.290, Ordenanza Municipal N° 542). Cada finalidad etiquetada.
- **Minimización**: catálogos en vez de texto libre; `observaciones` tratado como sensible.
- **Deber de información**: aviso de privacidad al capturar propietario/receptor.
- **ARCO+ completo → SP-8** (módulo cumplimiento). Aquí se garantiza el **sustrato**: PII aislada, cifrada, auditada, con retención básica.

---

## 6. Mapeo de roles (reusa los 10 roles de SP-1)

| Rol | En el corral |
|---|---|
| `funcionario_terreno` | Inspector: crea ingreso, adjunta evidencias, cambia estado de lo asignado (ABAC por departamento de Tránsito) |
| `digitador` | Ingresa/edita fichas |
| `operador` | Monitorea / despacha |
| `supervisor` | Control total del corral: entrega, remate |
| `admin_municipal` | Catálogos, umbral de días, usuarios |
| `dpo` | Accede PII (propietario/receptor), retención |
| `jefe_departamento` | Analítica acotada (Tránsito) |
| `consulta` | Solo lectura (alcalde/concejo) |

Autorización `deny-by-default`, decisiones server-side, verificación a nivel de objeto (previene IDOR/BOLA).

---

## 7. UI / Lenguaje visual

- **Tokens del DEMO** (`:root` HSL claro+oscuro, IBM Plex Sans/Mono, acento casi-negro, píldoras, radios 6/8/12, overlines en mayúsculas, `tabular-nums`) extraídos a `packages/ui`; los usan el monitor y la custodia.
- **Reskin funcional** de las pantallas del cliente:
  - **Ficha mobile-first + bottom-nav** (inspector).
  - **Consola desktop con tabla** (administración): ID/vehículo/patente/año/acta-infracción/custodia/arancel/estado/acciones.
  - **Panel de estadísticas** estilo DEMO (charts CSS): por estado, entidad, tipo, ingresos/salidas por año.
  - **Acta A4 imprimible** con bloque de firmas (Inspector/Ministro de Fe, Encargado de Corrales, Propietario) vía stylesheet de impresión, look de documento oficial.
- Estados del corral con **colores semánticos** (como los 6 estados del demo). Cards blancas borde 1px, badges píldora, KPIs con `tabular-nums`.
- Se cubre la **accesibilidad (a11y)** que quedó pendiente del dashboard mockup.
- **PWA**: manifest completo (con iconos, hoy vacíos), instalable y responsive. El service worker real / offline outbox es fast-follow (no en este SP).

---

## 8. ETL de migración histórica

- **Fuentes**: `ORDENADO` (canónico) + `RESPALDO` (enriquece por patente) + `Hoja1` (año en curso), consolidado por `N° INGRESO`.
- **Normalización**: tablas de mapeo para los vocabularios sucios (llave, tipo de vehículo, grúa, procedencia, estado, tribunal) → catálogos limpios.
- **Saneamiento**: fechas outlier (1900, 3019) → flag/null; placeholders PPU (`NO`/`SIN PPU`) → patente null; tipos mixtos coaccionados; PII de hojas de remate cifrada al cargar.
- **Mapeo de estados**: `ENTREGADO→entregado`, `CORRAL→ingresado` (o `apto_remate` según antigüedad), `REMATADO→rematado`, `DEV. PLACA→dev_placa`, `SUBASTA/2° SUBASTA→subasta`.
- **Garantías**: re-ejecutable sin duplicar (upsert por `n_ingreso`); **dry-run**; **reporte de filas rechazadas/ambiguas** para revisión humana.
- **Resultado**: ~727 en `ingresado`/`apto_remate` (lo vivo) + ~13 años de histórico consultable.

---

## 9. Alcance y criterios de aceptación

### 9.1 Entregables

1. Esquema + migraciones + RLS/append-only de `custodia-vehicular`.
2. API NestJS: CRUD ficha, cambio de estado (máquina validada), pago, entrega, remate, adjuntos; **autorización y auditoría cableadas**.
3. DTOs Zod en `packages/contracts`.
4. PWA web: ficha mobile, consola desktop, estadísticas, acta A4, búsqueda/filtros — en lenguaje DEMO.
5. ETL histórico idempotente + reporte de rechazos.
6. Validación RUT/patente + cifrado de PII + adjuntos en object storage.
7. Tokens del DEMO extraídos a `packages/ui`.
8. Tests (ver 9.2) + ADR del modelo de custodia + docs (`AGENTS.md`/`CLAUDE.md` del módulo).

### 9.2 Criterios de aceptación (verificables)

- [ ] `turbo build` y `turbo lint` verdes; boundaries de import fallan el build si se violan.
- [ ] Aislamiento de tenant probado en las tablas nuevas (RLS, rol `app_role` sin BYPASSRLS): tenant A no lee/escribe filas de B.
- [ ] `deny-by-default`: rol sin permiso → 403; verificación a nivel de objeto.
- [ ] PII cifrada + blind index; **búsqueda exacta por patente/RUT funciona**; ninguna PII en claro en la DB.
- [ ] `custodia_estado_historial` append-only: un UPDATE/DELETE falla.
- [ ] Máquina de estados: una transición inválida es rechazada por el dominio.
- [ ] Regla de 30 días: el job marca `apto_remate` y registra la transición en el historial.
- [ ] ETL reproducible: carga N registros, emite reporte de rechazos, re-ejecución no duplica (idempotente).
- [ ] Validación de RUT (DV) y patente chilena rechaza entradas inválidas.
- [ ] Acta A4 imprime con bloque de firmas; auditoría registra cambios de estado/entrega/acceso a PII.
- [ ] UI usa los tokens del DEMO (claro + oscuro) y es responsive/instalable como PWA.
- [ ] ADR escrito para el modelo de custodia (episodio + PII aislada + catálogos).

### 9.3 Fuera de alcance (este SP)

- IA / OCR / copiloto legal / voz / TTS (SP posterior, con proveedor y base legal definidos).
- Cola offline real (Dexie outbox, sync, conflictos) — **fast-follow inmediato**, su propio incremento.
- ARCO+ completo (SP-8, módulo cumplimiento).
- Devolución de placas como flujo (solo se modela el estado `dev_placa`).
- Notificaciones push.
- Firma electrónica avanzada del acta (SP-9, expediente electrónico 21.180).

---

## 10. Riesgos y dependencias

| Riesgo / dependencia | Mitigación |
|---|---|
| **GitHub Actions bloqueado por billing** | CI validado en local con evidencia (como en SP-1) hasta destrabar el cobro |
| Object storage en región Chile + KMS | Decidir GCP Santiago vs Azure Chile Central antes de desplegar; en dev, storage local cifrado |
| Calidad de la BBDD (fechas corruptas, 221 variantes) | ETL con dry-run + reporte de rechazos + revisión humana antes de congelar |
| PII de propietarios en hojas de remate (67 personas con RUT+nombre) | Cifrado + acceso reforzado + minimización desde el diseño |
| Búsqueda parcial de patente no disponible por cifrado | Aceptado; búsqueda exacta cubre el uso real; parcial se evalúa si el uso lo exige |
| Plazo legal de remate podría variar por causal | Umbral como catálogo configurable (no hardcode de 30) |

---

## Apéndice — Trazabilidad a los insumos

- **App mobile**: `APP MOBIL/actualizaci_n_de_ficha_de_veh_culo (1).tsx` (2.858 líneas). Ficha ~22 campos, 8 catálogos, 3 estados, regla 30 días.
- **BBDD**: `BBDD autos/BASE DATOS PATIO AUTOS ACTUALIZADO.xlsx`, 12 hojas; canónica `ORDENADO` (9.543 filas), PK `N° INGRESO`.
- **DEMO**: `DEMO/iquique-monitor-v2.html` — tokens `:root` (líneas 14–101), IBM Plex, colores por tipo/estado.
- **Código base**: `apps/api` (NestJS 11), `apps/web` (Next 16 + FSD), `packages/{db,auth,crypto,contracts,config}`; RLS en `packages/db` (`withTenant`, `9001`/`9002`).
