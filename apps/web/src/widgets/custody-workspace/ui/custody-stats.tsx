import {
  AlertTriangle,
  CarFront,
  CircleCheck,
  Clock3,
  Landmark,
} from "lucide-react";
import { ENTITY_OPTIONS } from "../model/catalogs";
import { DEMO_TODAY } from "../model/demo-data";
import { getDaysInCustody, isTerminalStatus } from "../model/custody";
import { STATUS_OPTIONS } from "../model/status-contract";
import type { CustodyVehicle } from "../model/types";
import { StatusBadge } from "./status-badge";
import baseStyles from "./custody-workspace.module.css";
import statsStyles from "./custody-stats.module.css";

const styles = { ...baseStyles, ...statsStyles };

export function CustodyStats({ vehicles }: { vehicles: CustodyVehicle[] }) {
  const active = vehicles.filter(
    (vehicle) => !vehicle.isAnnulled && !isTerminalStatus(vehicle.status),
  ).length;
  const critical = vehicles.filter(
    (vehicle) =>
      !vehicle.isAnnulled &&
      vehicle.status === "Ingresado" &&
      getDaysInCustody(vehicle.entryDate, DEMO_TODAY) >= 30,
  ).length;
  const delivered = vehicles.filter(
    (vehicle) => !vehicle.isAnnulled && vehicle.status === "Entregado",
  ).length;
  const averageDays = Math.round(
    vehicles.reduce(
      (sum, vehicle) => sum + getDaysInCustody(vehicle.entryDate, DEMO_TODAY),
      0,
    ) / Math.max(vehicles.length, 1),
  );
  const entityCounts = ENTITY_OPTIONS.map((entity) => ({
    entity,
    count: vehicles.filter((vehicle) => vehicle.entity === entity).length,
  }))
    .filter((item) => item.count)
    .sort((a, b) => b.count - a.count);
  const maximumEntity = Math.max(...entityCounts.map((item) => item.count), 1);

  return (
    <section className={styles.viewStack} aria-labelledby="custody-stats-title">
      <div className={styles.viewHeading}>
        <div>
          <p className={styles.overline}>Lectura operativa</p>
          <h2 id="custody-stats-title" tabIndex={-1}>
            Estadísticas de demostración
          </h2>
          <p>
            Indicadores calculados únicamente sobre los registros ficticios en
            memoria.
          </p>
        </div>
      </div>
      <div className={styles.statGrid}>
        <article>
          <CarFront aria-hidden="true" size={20} />
          <span>En patio</span>
          <strong>{active}</strong>
          <small>Ingresados, aptos y en subasta</small>
        </article>
        <article>
          <AlertTriangle aria-hidden="true" size={20} />
          <span>Revisión de plazo</span>
          <strong>{critical}</strong>
          <small>Regla demo de 30 días</small>
        </article>
        <article>
          <CircleCheck aria-hidden="true" size={20} />
          <span>Entregados</span>
          <strong>{delivered}</strong>
          <small>Cierre con pago previo</small>
        </article>
        <article>
          <Clock3 aria-hidden="true" size={20} />
          <span>Permanencia media</span>
          <strong>
            {averageDays}
            <em> días</em>
          </strong>
          <small>Todos los estados</small>
        </article>
      </div>
      <div className={styles.analyticsGrid}>
        <article className={styles.analyticsCard}>
          <div className={styles.detailCardTitle}>
            <CarFront aria-hidden="true" size={18} />
            <h3>Distribución por estado</h3>
          </div>
          <ul className={styles.barList}>
            {STATUS_OPTIONS.map((status) => {
              const count = vehicles.filter(
                (vehicle) => vehicle.status === status,
              ).length;
              const percentage = Math.round(
                (count / Math.max(vehicles.length, 1)) * 100,
              );
              return (
                <li key={status}>
                  <div>
                    <StatusBadge status={status} />
                    <strong>{count}</strong>
                  </div>
                  <div
                    className={styles.barTrack}
                    aria-label={`${status}: ${percentage}%`}
                  >
                    <span style={{ width: `${percentage}%` }} />
                  </div>
                  <small>{percentage}% del total demo</small>
                </li>
              );
            })}
          </ul>
        </article>
        <article className={styles.analyticsCard}>
          <div className={styles.detailCardTitle}>
            <Landmark aria-hidden="true" size={18} />
            <h3>Entidades solicitantes</h3>
          </div>
          <ul className={styles.entityList}>
            {entityCounts.map(({ entity, count }) => (
              <li key={entity}>
                <div>
                  <span>{entity}</span>
                  <strong>{count}</strong>
                </div>
                <div className={styles.barTrack}>
                  <span
                    style={{ width: `${(count / maximumEntity) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </article>
      </div>
      <p className={styles.analyticsNote}>
        Estos indicadores no representan operación municipal real y no deben
        usarse para decisiones administrativas.
      </p>
    </section>
  );
}
