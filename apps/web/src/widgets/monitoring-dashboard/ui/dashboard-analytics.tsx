import type { CSSProperties } from "react";
import { BarChart3, Clock3, GitBranch } from "lucide-react";
import type { MonitoringEvent } from "../model/monitoring-data";
import { CATEGORIES, WORKFLOW } from "../model/monitoring-data";
import { countByHour, formatCount } from "../model/monitoring-filters";
import styles from "./dashboard-analytics.module.css";

interface DashboardAnalyticsProps {
  readonly scopedEvents: readonly MonitoringEvent[];
  readonly visibleEvents: readonly MonitoringEvent[];
  readonly selectedHour: number | null;
  readonly onHourChange: (hour: number | null) => void;
}

type ChartStyle = CSSProperties & {
  "--bar-height"?: string;
  "--series-color"?: string;
  "--workflow-color"?: string;
  "--distribution-width"?: string;
};

export function DashboardAnalytics({
  scopedEvents,
  visibleEvents,
  selectedHour,
  onHourChange,
}: DashboardAnalyticsProps) {
  const hourCounts = countByHour(scopedEvents);
  const maxHourCount = Math.max(...hourCounts, 1);
  const maxCategoryCount = Math.max(
    ...CATEGORIES.map(
      (category) =>
        visibleEvents.filter((event) => event.category === category.id).length,
    ),
    1,
  );

  return (
    <section
      className={styles.analytics}
      aria-label="Analítica del período filtrado"
    >
      <article className={`${styles.card} ${styles.hourCard}`}>
        <header className={styles.cardHeader}>
          <div className={styles.titleIcon}>
            <Clock3 aria-hidden="true" />
          </div>
          <div>
            <h2>Eventos por hora</h2>
            <p>Selecciona una hora para cruzar mapa e historial.</p>
          </div>
          {selectedHour === null ? null : (
            <button type="button" onClick={() => onHourChange(null)}>
              Quitar hora
            </button>
          )}
        </header>

        <div
          className={styles.hourChart}
          role="group"
          aria-label="Eventos agrupados por hora"
        >
          {hourCounts.map((count, hour) => {
            const hourEvents = scopedEvents.filter(
              (event) => Number.parseInt(event.time.slice(0, 2), 10) === hour,
            );
            return (
              <button
                key={hour}
                type="button"
                disabled={count === 0}
                aria-label={`${String(hour).padStart(2, "0")}:00, ${count} ${count === 1 ? "evento" : "eventos"}`}
                aria-pressed={selectedHour === hour}
                className={
                  selectedHour === hour ? styles.hourSelected : undefined
                }
                onClick={() =>
                  onHourChange(selectedHour === hour ? null : hour)
                }
              >
                <span className={styles.hourValue} aria-hidden="true">
                  {count || ""}
                </span>
                <span
                  className={styles.barStack}
                  aria-hidden="true"
                  style={
                    {
                      "--bar-height": `${Math.max((count / maxHourCount) * 100, 4)}%`,
                    } as ChartStyle
                  }
                >
                  {CATEGORIES.map((category) => {
                    const categoryCount = hourEvents.filter(
                      (event) => event.category === category.id,
                    ).length;
                    return categoryCount ? (
                      <span
                        key={category.id}
                        style={
                          {
                            flex: categoryCount,
                            "--series-color": category.color,
                          } as ChartStyle
                        }
                      />
                    ) : null;
                  })}
                </span>
                <span className={styles.hourLabel} aria-hidden="true">
                  {hour % 3 === 0 ? String(hour).padStart(2, "0") : ""}
                </span>
              </button>
            );
          })}
        </div>

        <details className={styles.dataTable}>
          <summary>Ver datos horarios en tabla</summary>
          <div>
            <table>
              <caption>Eventos del período agrupados por hora</caption>
              <thead>
                <tr>
                  <th scope="col">Hora</th>
                  <th scope="col">Eventos</th>
                </tr>
              </thead>
              <tbody>
                {hourCounts.map((count, hour) => (
                  <tr key={hour}>
                    <th scope="row">{String(hour).padStart(2, "0")}:00</th>
                    <td>{count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </article>

      <article className={styles.card}>
        <header className={styles.cardHeader}>
          <div className={styles.titleIcon}>
            <BarChart3 aria-hidden="true" />
          </div>
          <div>
            <h2>Distribución por tipo</h2>
            <p>Composición del resultado visible.</p>
          </div>
        </header>
        <div className={styles.distribution}>
          {CATEGORIES.map((category) => {
            const count = visibleEvents.filter(
              (event) => event.category === category.id,
            ).length;
            return (
              <div key={category.id}>
                <span className={styles.seriesLabel}>
                  <span
                    style={{ "--series-color": category.color } as ChartStyle}
                    aria-hidden="true"
                  />
                  {category.label}
                </span>
                <span className={styles.track} aria-hidden="true">
                  <span
                    style={
                      {
                        "--series-color": category.color,
                        "--distribution-width": `${(count / maxCategoryCount) * 100}%`,
                      } as ChartStyle
                    }
                  />
                </span>
                <strong>{formatCount(count)}</strong>
              </div>
            );
          })}
        </div>
      </article>

      <article className={styles.card}>
        <header className={styles.cardHeader}>
          <div className={styles.titleIcon}>
            <GitBranch aria-hidden="true" />
          </div>
          <div>
            <h2>Flujo operativo</h2>
            <p>Eventos por estado actual.</p>
          </div>
        </header>
        <div className={styles.workflow}>
          {WORKFLOW.map((workflow) => {
            const count = visibleEvents.filter(
              (event) => event.status === workflow.id,
            ).length;
            return (
              <div
                key={workflow.id}
                style={{ "--workflow-color": workflow.color } as ChartStyle}
              >
                <span>{workflow.label}</span>
                <strong>{formatCount(count)}</strong>
              </div>
            );
          })}
        </div>
      </article>
    </section>
  );
}
