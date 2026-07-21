import { TimerReset } from "lucide-react";
import type { MonitoringEvent } from "../model/monitoring-data";
import { formatCount } from "../model/monitoring-filters";
import styles from "./dashboard-kpis.module.css";

interface KpiSummary {
  readonly total: number;
  readonly open: number;
  readonly highPriority: number;
  readonly averageResponse: number | null;
}

interface DashboardKpisProps {
  readonly currentEvents: readonly MonitoringEvent[];
  readonly comparisonEvents: readonly MonitoringEvent[];
  readonly compareEnabled: boolean;
}

function summarize(events: readonly MonitoringEvent[]): KpiSummary {
  const responseTimes = events.flatMap((event) =>
    event.responseMinutes === undefined ? [] : [event.responseMinutes],
  );
  return {
    total: events.length,
    open: events.filter((event) =>
      ["pendiente", "en-camino", "en-progreso"].includes(event.status),
    ).length,
    highPriority: events.filter((event) => event.priority === "alta").length,
    averageResponse: responseTimes.length
      ? Math.round(
          responseTimes.reduce((total, value) => total + value, 0) /
            responseTimes.length,
        )
      : null,
  };
}

function KpiDelta({
  current,
  previous,
  lowerIsBetter,
}: {
  readonly current: number | null;
  readonly previous: number | null;
  readonly lowerIsBetter?: boolean;
}) {
  if (current === null || previous === null) {
    return <small className={styles.neutral}>Sin base comparable</small>;
  }
  const difference = current - previous;
  if (difference === 0)
    return (
      <small className={styles.neutral}>Sin cambio vs. período anterior</small>
    );

  const favorable =
    lowerIsBetter === undefined
      ? null
      : lowerIsBetter
        ? difference < 0
        : difference > 0;
  const tone =
    favorable === null
      ? styles.neutral
      : favorable
        ? styles.favorable
        : styles.unfavorable;
  const semanticLabel =
    favorable === null ? "variación" : favorable ? "favorable" : "desfavorable";
  return (
    <small className={tone}>
      {difference > 0 ? "↑" : "↓"} {formatCount(Math.abs(difference))} ·{" "}
      {semanticLabel}
    </small>
  );
}

export function DashboardKpis({
  currentEvents,
  comparisonEvents,
  compareEnabled,
}: DashboardKpisProps) {
  const current = summarize(currentEvents);
  const previous = summarize(comparisonEvents);

  return (
    <section className={styles.kpis} aria-label="Resumen del filtro actual">
      <article>
        <span>Total eventos</span>
        <strong>{formatCount(current.total)}</strong>
        {compareEnabled ? (
          <KpiDelta current={current.total} previous={previous.total} />
        ) : (
          <small>Resultado del filtro actual</small>
        )}
      </article>
      <article>
        <span>Operativos abiertos</span>
        <strong>{formatCount(current.open)}</strong>
        {compareEnabled ? (
          <KpiDelta
            current={current.open}
            previous={previous.open}
            lowerIsBetter
          />
        ) : (
          <small>Pendientes o en atención</small>
        )}
      </article>
      <article>
        <span>Alta prioridad</span>
        <strong>{formatCount(current.highPriority)}</strong>
        {compareEnabled ? (
          <KpiDelta
            current={current.highPriority}
            previous={previous.highPriority}
            lowerIsBetter
          />
        ) : (
          <small>
            {current.total
              ? `${Math.round((current.highPriority / current.total) * 100)}% del total`
              : "Sin eventos visibles"}
          </small>
        )}
      </article>
      <article>
        <span>Respuesta promedio</span>
        <strong>
          {current.averageResponse ?? "—"}
          {current.averageResponse === null ? null : <em> min</em>}
        </strong>
        {compareEnabled ? (
          <KpiDelta
            current={current.averageResponse}
            previous={previous.averageResponse}
            lowerIsBetter
          />
        ) : (
          <small>
            <TimerReset aria-hidden="true" />
            Sólo eventos con respuesta registrada
          </small>
        )}
      </article>
    </section>
  );
}
