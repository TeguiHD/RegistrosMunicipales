# Sistema visual de la Plataforma Municipal

Este paquete contiene el contrato visual común del Monitor y Custodia. Su fuente
canónica es `DEMO/iquique-monitor-v2.html`; una librería o preset nunca debe
reemplazar esa identidad.

## Principios no negociables

- Neutros cálidos, superficies con borde y profundidad discreta.
- IBM Plex Sans para interfaz e IBM Plex Mono para folios, horas y métricas.
- Radios de 6, 8 y 12 px. Las píldoras se reservan para estados y filtros.
- Color semántico redundante con texto o icono; nunca comunicar sólo por color.
- Densidad operacional legible: 15 px base y al menos 44 px de objetivo táctil.
- Movimiento breve sobre `opacity`/`transform`, desactivable con
  `prefers-reduced-motion`.
- Claro, oscuro automático/manual y contraste elevado desde los mismos tokens.
- `dvh`/`svh`, safe areas y variables de `VisualViewport` para teclado móvil.

## Uso

La aplicación importa una sola vez:

```ts
import "@plataforma/ui/styles.css";
```

Los componentes consumen roles (`--surface`, `--foreground`, `--border`,
`--danger`, `--success`) y taxonomías (`--category-*`, `--workflow-*`,
`--custodia-*`). No deben introducir paletas paralelas por pantalla.

## Límites de seguridad

Los tokens y componentes no persisten información. Una preferencia visual puede
guardarse en una cookie no sensible; expedientes, patentes, RUT, evidencias y acciones de negocio
nunca deben usar `localStorage`, `sessionStorage`, Cache Storage ni IndexedDB sin
el diseño de cifrado, retención, tenant y outbox aprobado para esa finalidad.

La política CSP de producción permite conexiones sólo al mismo origen. La API
de NestJS debe publicarse detrás del mismo reverse proxy o añadirse mediante una
lista explícita por entorno; nunca se abren orígenes con comodines.

El service worker sólo elimina namespaces de caché propios (`iquique-*`,
`plataforma-alertas-*`, `plataforma-municipal-*`). No se debe ampliar esa lista
sin inventariar primero las otras aplicaciones que compartan el origen.
