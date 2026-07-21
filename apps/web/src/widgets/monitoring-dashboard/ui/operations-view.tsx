"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import {
  Activity,
  Layers3,
  MapPin,
  MousePointerClick,
  SearchX,
} from "lucide-react";
import type { MonitoringEvent } from "../model/monitoring-data";
import {
  PRIORITY_LABELS,
  categoryById,
  workflowById,
} from "../model/monitoring-data";
import { formatCount, formatShortDate } from "../model/monitoring-filters";
import historyStyles from "./event-history.module.css";
import styles from "./operations-view.module.css";
import { SelectedEventDetail } from "./selected-event-detail";

interface OperationsViewProps {
  readonly events: readonly MonitoringEvent[];
  readonly selectedId: string | null;
  readonly showMarkers: boolean;
  readonly showDensity: boolean;
  readonly onSelect: (id: string) => void;
  readonly onClearSelection: () => void;
  readonly onShowMarkersChange: (visible: boolean) => void;
  readonly onShowDensityChange: (visible: boolean) => void;
}

type EventStyle = CSSProperties & {
  "--event-color": string;
  "--event-fg": string;
  "--status-color": string;
  "--map-x"?: string;
  "--map-y"?: string;
  "--density-size"?: string;
};

function eventStyle(event: MonitoringEvent, withPosition = false): EventStyle {
  const prioritySize =
    event.priority === "alta" ? 84 : event.priority === "media" ? 66 : 52;
  return {
    "--event-color": categoryById(event.category).color,
    "--event-fg": categoryById(event.category).foreground,
    "--status-color": workflowById(event.status).color,
    ...(withPosition
      ? {
          "--map-x": `${event.mapX}%`,
          "--map-y": `${event.mapY}%`,
          "--density-size": `${prioritySize}px`,
        }
      : {}),
  };
}

function EventBadge({ event }: { readonly event: MonitoringEvent }) {
  const category = categoryById(event.category);
  return (
    <span className={historyStyles.categoryBadge} style={eventStyle(event)}>
      <span aria-hidden="true" />
      {category.shortLabel}
    </span>
  );
}

export function OperationsView({
  events,
  selectedId,
  showMarkers,
  showDensity,
  onSelect,
  onClearSelection,
  onShowMarkersChange,
  onShowDensityChange,
}: OperationsViewProps) {
  const selectedButtonRef = useRef<HTMLButtonElement | null>(null);
  const selectedEvent = events.find((event) => event.id === selectedId) ?? null;
  const resultLabel = `${formatCount(events.length)} ${events.length === 1 ? "resultado ordenado" : "resultados ordenados"} por fecha`;

  useEffect(() => {
    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    selectedButtonRef.current?.scrollIntoView?.({
      block: "nearest",
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [selectedId]);

  return (
    <section
      className={styles.operations}
      aria-label="Actividad territorial e historial"
    >
      <article className={styles.card}>
        <header className={styles.cardHeader}>
          <div>
            <p className={styles.overline}>Vista territorial</p>
            <h2>Actividad en Iquique</h2>
            <p>{formatCount(events.length)} eventos en el filtro actual</p>
          </div>
          <div
            className={styles.mapTools}
            role="group"
            aria-label="Capas del mapa"
          >
            <button
              type="button"
              aria-pressed={showDensity}
              className={showDensity ? styles.toolActive : undefined}
              onClick={() => onShowDensityChange(!showDensity)}
            >
              <Activity aria-hidden="true" />
              Densidad
            </button>
            <button
              type="button"
              aria-pressed={showMarkers}
              className={showMarkers ? styles.toolActive : undefined}
              onClick={() => onShowMarkersChange(!showMarkers)}
            >
              <Layers3 aria-hidden="true" />
              Marcadores
            </button>
          </div>
        </header>

        <div
          id="monitor-map"
          className={styles.map}
          role="region"
          aria-label={`Mapa esquemático de Iquique con ${events.length} eventos filtrados`}
        >
          <div className={styles.ocean} aria-hidden="true" />
          <div className={styles.coastline} aria-hidden="true" />
          <div className={styles.streetGrid} aria-hidden="true" />
          <div
            className={`${styles.road} ${styles.roadNorth}`}
            aria-hidden="true"
          />
          <div
            className={`${styles.road} ${styles.roadCentral}`}
            aria-hidden="true"
          />
          <div
            className={`${styles.road} ${styles.roadSouth}`}
            aria-hidden="true"
          />
          <span
            className={`${styles.zone} ${styles.zoneZofri}`}
            aria-hidden="true"
          >
            ZOFRI
          </span>
          <span
            className={`${styles.zone} ${styles.zoneCentro}`}
            aria-hidden="true"
          >
            CENTRO
          </span>
          <span
            className={`${styles.zone} ${styles.zoneCavancha}`}
            aria-hidden="true"
          >
            CAVANCHA
          </span>
          <span
            className={`${styles.zone} ${styles.zoneBrava}`}
            aria-hidden="true"
          >
            PLAYA BRAVA
          </span>

          {showDensity ? (
            <div className={styles.densityLayer} aria-hidden="true">
              {events.map((event) => (
                <span key={event.id} style={eventStyle(event, true)} />
              ))}
            </div>
          ) : null}

          {showMarkers ? (
            <div
              className={styles.markerLayer}
              aria-label="Marcadores de eventos"
            >
              {events.map((event) => {
                const category = categoryById(event.category);
                const isSelected = event.id === selectedId;
                return (
                  <button
                    key={event.id}
                    type="button"
                    aria-label={`Seleccionar ${category.label}: ${event.description}, ${event.location}`}
                    aria-pressed={isSelected}
                    className={isSelected ? styles.markerSelected : undefined}
                    style={eventStyle(event, true)}
                    onClick={() => onSelect(event.id)}
                  >
                    <span>{category.marker}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className={styles.mapPrompt} aria-live="polite">
            <MousePointerClick aria-hidden="true" />
            {selectedEvent ? (
              <span>
                <strong>{selectedEvent.location}</strong>
                {selectedEvent.description}
              </span>
            ) : (
              <span>
                <strong>Explora el territorio</strong>
                Selecciona un marcador o un evento del historial.
              </span>
            )}
          </div>
        </div>

        {selectedEvent ? (
          <SelectedEventDetail
            event={selectedEvent}
            onClose={onClearSelection}
          />
        ) : null}

        <footer className={styles.mapFooter}>
          <span>
            <MapPin aria-hidden="true" /> Iquique · Tarapacá
          </span>
          <span>Mapa esquemático · Datos de demostración</span>
        </footer>
      </article>

      <aside
        className={`${styles.card} ${historyStyles.history}`}
        aria-labelledby="event-history-title"
      >
        <header className={styles.cardHeader}>
          <div>
            <p className={styles.overline}>Cola operativa</p>
            <h2 id="event-history-title">Historial de eventos</h2>
            <p aria-live="polite">{resultLabel}</p>
          </div>
          <span className={historyStyles.resultCount} aria-hidden="true">
            {formatCount(events.length)}
          </span>
        </header>

        {events.length ? (
          <ol className={historyStyles.eventList}>
            {events.map((event) => {
              const workflow = workflowById(event.status);
              const isSelected = selectedId === event.id;
              return (
                <li key={event.id}>
                  <button
                    ref={isSelected ? selectedButtonRef : undefined}
                    type="button"
                    aria-pressed={isSelected}
                    className={
                      isSelected ? historyStyles.eventSelected : undefined
                    }
                    style={eventStyle(event)}
                    onClick={() => onSelect(event.id)}
                  >
                    <span className={historyStyles.eventTopline}>
                      <time dateTime={`${event.date}T${event.time}:00-04:00`}>
                        {event.time} · {formatShortDate(event.date)}
                      </time>
                      <EventBadge event={event} />
                    </span>
                    <strong>{event.location}</strong>
                    <span className={historyStyles.streets}>
                      <MapPin aria-hidden="true" />
                      {event.streets}
                    </span>
                    <span className={historyStyles.description}>
                      {event.description}
                    </span>
                    <span className={historyStyles.eventFooter}>
                      <span
                        className={historyStyles.workflowBadge}
                        style={eventStyle(event)}
                      >
                        <span aria-hidden="true" />
                        {workflow.label}
                      </span>
                      <span>
                        Prioridad{" "}
                        {PRIORITY_LABELS[event.priority].toLocaleLowerCase(
                          "es-CL",
                        )}
                      </span>
                    </span>
                    <span className={historyStyles.unit}>{event.unit}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className={historyStyles.emptyState} role="status">
            <SearchX aria-hidden="true" />
            <strong>Sin eventos para estos filtros</strong>
            <p>Ajusta el período o limpia uno de los filtros activos.</p>
          </div>
        )}
      </aside>
    </section>
  );
}
