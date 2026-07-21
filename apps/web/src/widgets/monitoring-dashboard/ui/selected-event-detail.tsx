import type { CSSProperties } from "react";
import { Building2, CarFront, Route, X } from "lucide-react";
import type { MonitoringEvent } from "../model/monitoring-data";
import {
  PRIORITY_LABELS,
  categoryById,
  workflowById,
} from "../model/monitoring-data";
import styles from "./selected-event-detail.module.css";

interface SelectedEventDetailProps {
  readonly event: MonitoringEvent;
  readonly onClose: () => void;
}

export function SelectedEventDetail({
  event,
  onClose,
}: SelectedEventDetailProps) {
  const category = categoryById(event.category);
  const workflow = workflowById(event.status);
  const style = {
    "--event-color": category.color,
    "--status-color": workflow.color,
  } as CSSProperties;

  return (
    <section
      className={styles.detail}
      aria-labelledby="selected-event-title"
      style={style}
    >
      <header>
        <div>
          <span className={styles.badge}>{category.label}</span>
          <h3 id="selected-event-title">{event.location}</h3>
          <p>{event.description}</p>
        </div>
        <button
          type="button"
          aria-label="Cerrar detalle del evento"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </button>
      </header>
      <dl>
        <div>
          <dt>Estado</dt>
          <dd>
            <span className={styles.statusDot} aria-hidden="true" />
            {workflow.label}
          </dd>
        </div>
        <div>
          <dt>Prioridad</dt>
          <dd>{PRIORITY_LABELS[event.priority]}</dd>
        </div>
        <div>
          <dt>Fuente</dt>
          <dd>
            <Building2 aria-hidden="true" />
            {event.source}
          </dd>
        </div>
        <div>
          <dt>Unidad responsable</dt>
          <dd>{event.unit}</dd>
        </div>
        {event.derivation ? (
          <div>
            <dt>Derivación</dt>
            <dd>
              <Route aria-hidden="true" />
              {event.derivation}
            </dd>
          </div>
        ) : null}
        {event.vehicle ? (
          <div className={styles.vehicle}>
            <dt>Vehículo demostrativo</dt>
            <dd>
              <CarFront aria-hidden="true" />
              {event.vehicle.internalCode} · {event.vehicle.type} ·{" "}
              {event.vehicle.model} · {event.vehicle.color}
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
