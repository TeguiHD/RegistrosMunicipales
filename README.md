# Iquique — Centro de Monitoreo de Alertas (v2)

Demo funcional de un dashboard de monitoreo urbano para Iquique con mapa real, georreferenciación, heatmap, comparación de períodos y conexión a Google Sheets.

## Inicio rápido

1. Abre `iquique-monitor-v2.html` con doble click en cualquier navegador moderno.
2. El dashboard arranca con **datos de muestra** (~110 eventos repartidos en 14 días).
3. Para conectar tu propio Google Sheet, ver la sección "Conectar Google Sheets" más abajo.

## Categorías de eventos (8)

| Tipo | Color | Subtipos |
|------|-------|----------|
| `policial` | azul | `robo`, `hurto`, `dvif`, `alcohol_drogas` |
| `emergencia` (1520) | rojo | `cardiaca`, `accidente` |
| `transito` | morado | `exceso_velocidad`, `mal_estacionado`, `luz_roja`, `sin_documentos`, `no_detenerse` |
| `rina` | coral | — |
| `vertedero` | ámbar | — |
| `situacion_calle` | turquesa | — |
| `alumbrado` | amarillo | — |
| `infraestructura` | gris | — |

## Estados del workflow

1. `pendiente` — sin asignar todavía
2. `en_camino` — recurso despachado, en tránsito
3. `en_progreso` — recurso en sitio trabajando
4. `finalizado` — cerrado exitosamente
5. `cancelado` — no procede o fue falsa alarma
6. `derivado` — pasado a otra entidad (típicamente Carabineros para alcohol/drogas)

Los eventos en estado `en_camino` y `en_progreso` muestran un anillo pulsante en su marcador del mapa.

## Prioridad

`alta`, `media`, `baja` — afecta el peso del evento en el heatmap (1.0 / 0.65 / 0.4).

## Filtros disponibles

- **Período**: Hoy, Ayer, 7 días, 30 días, o rango personalizado con date pickers
- **Comparación**: activa el botón "Comparar período" para ver delta vs período inmediatamente anterior del mismo largo
- **Tipo**: 8 chips multi-seleccionables
- **Subtipo**: dropdown (robo, hurto, DVIF, alcohol/drogas)
- **Estado**: dropdown con los 6 estados
- **Prioridad**: dropdown alta/media/baja
- **Búsqueda libre**: por calle, zona, patente, responsable, descripción
- **Hora específica**: click en barra del gráfico de horas

## Interacciones

- **Click en marcador** → abre popup con detalle, resalta evento en historial
- **Click en evento del historial** → vuela el mapa al punto + abre popup + zoom 16
- **Click en barra de hora** → filtra y muestra panel inferior con eventos de esa hora; click de nuevo para deseleccionar
- **Toggle "Mapa de calor"** → activa overlay heatmap con gradiente azul→rojo
- **Toggle "Marcadores"** → oculta marcadores (útil al ver solo el heatmap)
- **Centrar** → vuelve a vista global Iquique

## Conectar Google Sheets

### Paso 1: Crear el sheet con esta estructura

Las columnas obligatorias en la primera fila deben ser (en este orden o mezcladas, pero con estos nombres exactos en minúsculas):

```
id, fecha, hora, tipo, subtipo, lat, lng, zona, ubicacion, calles, descripcion,
prioridad, estado, responsable, fuente, derivacion,
vehiculo_tipo, vehiculo_patente, vehiculo_marca, vehiculo_color
```

Usa `plantilla-google-sheet.csv` (incluido) como base. Puedes importarlo a Google Sheets con Archivo → Importar → Subir.

**Reglas de valores:**
- `fecha`: formato `YYYY-MM-DD` (ej. `2026-05-18`)
- `hora`: formato `HH:MM` 24h (ej. `14:25`)
- `tipo`: uno de los 8 tipos listados arriba (en minúscula, sin acentos)
- `subtipo`: dejarlo vacío si no aplica, o uno de los valores válidos
- `lat`/`lng`: decimales con punto (ej. `-20.21428`)
- `prioridad`: `alta`, `media`, `baja`
- `estado`: `pendiente`, `en_camino`, `en_progreso`, `finalizado`, `cancelado`, `derivado`
- `derivacion`: dejarlo vacío excepto para casos derivados (ej. `Carabineros`)
- Campos de vehículo: solo para tipo `transito`; dejarlos vacíos en otros eventos

### Paso 2: Publicar el sheet como CSV

En el Google Sheet:
1. Archivo → **Compartir** → **Publicar en la web**
2. Selecciona la pestaña con los datos
3. Formato: **Valores separados por comas (.csv)**
4. Click en "Publicar" → copia la URL que aparece

### Paso 3: Pegar la URL en el dashboard

Abre `iquique-monitor-v2.html` en un editor y busca cerca del inicio del script:

```js
const CONFIG = {
  GOOGLE_SHEET_CSV_URL: '',  // ← pegar aquí la URL
};
```

Pega la URL entre las comillas. Guarda y recarga.

El indicador de la esquina superior derecha cambiará a verde "Google Sheets conectado · N eventos". Si hay un error, mostrará el mensaje y caerá automáticamente a los datos de muestra.

### Limitaciones del approach con CSV publicado

- Google cachea el CSV publicado por unos minutos, así que cambios recientes pueden tardar 1-5 min en reflejarse
- No requiere API key ni autenticación → el sheet queda públicamente legible vía esa URL (no es problema para datos no sensibles, pero ten en cuenta)
- Para tiempo real estricto o datos privados, conviene migrar a Google Sheets API v4 con OAuth, o reemplazar con backend propio + WebSocket/SSE

## Limitaciones y siguientes pasos

Esta es una **demo funcional**, no un sistema de producción. Para llevarlo a operación:

1. **Backend real**: reemplazar el fetch al CSV por un endpoint propio que reciba eventos vía POST y los exponga vía REST o WebSocket
2. **Autenticación**: agregar login (Auth0, Clerk, o propio) para que el panel sea privado por rol (operador, supervisor, ciudadano)
3. **Geocoding automático**: si las fuentes entregan solo lat/lng sin nombres de calle, usar Nominatim de OpenStreetMap (gratis, con rate limits) o un servicio pago para resolver intersecciones automáticamente
4. **Persistencia**: DB (PostgreSQL con PostGIS) para histórico mayor y consultas geoespaciales potentes
5. **Clustering en mapa**: con `leaflet.markercluster` cuando haya cientos de eventos en una zona
6. **Notificaciones push**: para eventos de alta prioridad
7. **Exportación**: CSV/Excel/PDF de los datos filtrados
8. **Auditoría**: log de cambios de estado y reasignaciones de responsable
9. **Móvil**: app nativa o PWA para que las cuadrillas en terreno puedan actualizar estados desde el mapa
10. **Integraciones reales**:
    - Carabineros (AUPOL no tiene API pública; se requieren convenios)
    - SAMU 1520 (requiere convenio formal)
    - Municipalidad Iquique (portal de transparencia activa tiene algunos datasets)
    - Aguas del Altiplano (infraestructura)
    - SISS (vertederos)

## Estructura del archivo

Un solo `iquique-monitor-v2.html` con todo embebido: HTML, CSS y JS. Dependencias externas:

- **Leaflet 1.9.4** (cdnjs) — mapa
- **leaflet.heat 0.2.0** (cdnjs) — mapa de calor
- **OpenStreetMap tiles** — fondo del mapa, gratis sin API key
- **IBM Plex Sans + Mono** (Google Fonts) — tipografía

Funciona offline-ish: las tiles requieren red, todo lo demás está embebido.
