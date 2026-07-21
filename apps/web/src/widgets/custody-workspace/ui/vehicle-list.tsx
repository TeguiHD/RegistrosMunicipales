import {
  AlertTriangle,
  CalendarDays,
  Download,
  Filter,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { ENTITY_OPTIONS } from "../model/catalogs";
import { DEMO_TODAY } from "../model/demo-data";
import { getDaysInCustody } from "../model/custody";
import { STATUS_OPTIONS } from "../model/status-contract";
import type { CustodyFilters, CustodyVehicle } from "../model/types";
import { StatusBadge } from "./status-badge";
import baseStyles from "./custody-workspace.module.css";
import listStyles from "./vehicle-list.module.css";

const styles = { ...baseStyles, ...listStyles };

type VehicleListProps = {
  allVehicles: CustodyVehicle[];
  vehicles: CustodyVehicle[];
  filters: CustodyFilters;
  onFiltersChange: (filters: CustodyFilters) => void;
  onOpen: (id: string) => void;
  onExport: () => void;
};

const emptyFilters: CustodyFilters = {
  query: "",
  status: "Todos",
  entity: "Todas",
  startDate: "",
  endDate: "",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

export function VehicleList({
  allVehicles,
  vehicles,
  filters,
  onFiltersChange,
  onOpen,
  onExport,
}: VehicleListProps) {
  const critical = vehicles.filter(
    (vehicle) =>
      !vehicle.isAnnulled &&
      vehicle.status === "Ingresado" &&
      getDaysInCustody(vehicle.entryDate, DEMO_TODAY) >= 30,
  );
  const filtersActive = Object.entries(filters).some(([key, value]) =>
    key === "status"
      ? value !== "Todos"
      : key === "entity"
        ? value !== "Todas"
        : Boolean(value),
  );

  const updateFilter = <Key extends keyof CustodyFilters>(
    key: Key,
    value: CustodyFilters[Key],
  ) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  return (
    <section aria-labelledby="custody-list-title" className={styles.viewStack}>
      <div className={styles.viewHeading}>
        <div>
          <p className={styles.overline}>Operación diaria</p>
          <h2 id="custody-list-title" tabIndex={-1}>
            Vehículos en custodia
          </h2>
          <p>Consulta, revisa plazos y abre cada expediente demostrativo.</p>
        </div>
        <button
          className={styles.secondaryButton}
          type="button"
          onClick={onExport}
        >
          <Download aria-hidden="true" size={17} /> Exportar CSV seguro
        </button>
      </div>

      <div className={styles.searchRow}>
        <label className={styles.searchField}>
          <span className={styles.srOnly}>Buscar vehículos</span>
          <Search aria-hidden="true" size={18} />
          <input
            aria-label="Buscar vehículos"
            autoComplete="off"
            list="custody-search-suggestions"
            name="custody-search"
            onChange={(event) => updateFilter("query", event.target.value)}
            placeholder="Patente, ID, marca, acta o infracción"
            type="search"
            value={filters.query}
          />
          <datalist id="custody-search-suggestions">
            {allVehicles.slice(0, 8).map((vehicle) => (
              <option key={vehicle.id} value={vehicle.plate}>
                {vehicle.id} · {vehicle.brand} {vehicle.model}
              </option>
            ))}
          </datalist>
        </label>
        {filtersActive && (
          <button
            className={styles.ghostButton}
            type="button"
            onClick={() => onFiltersChange(emptyFilters)}
          >
            <RotateCcw aria-hidden="true" size={16} /> Limpiar filtros
          </button>
        )}
      </div>

      <details className={styles.filterPanel} open={filtersActive || undefined}>
        <summary>
          <SlidersHorizontal aria-hidden="true" size={17} /> Filtros avanzados{" "}
          {filtersActive && <span>Activos</span>}
        </summary>
        <div className={styles.filterGrid}>
          <label>
            Estado
            <select
              name="status-filter"
              value={filters.status}
              onChange={(event) =>
                updateFilter(
                  "status",
                  event.target.value as CustodyFilters["status"],
                )
              }
            >
              <option value="Todos">Todos</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
          <label>
            Entidad solicitante
            <select
              name="entity-filter"
              value={filters.entity}
              onChange={(event) => updateFilter("entity", event.target.value)}
            >
              <option value="Todas">Todas</option>
              {ENTITY_OPTIONS.map((entity) => (
                <option key={entity}>{entity}</option>
              ))}
            </select>
          </label>
          <label>
            Ingreso desde
            <input
              name="start-date-filter"
              type="date"
              value={filters.startDate}
              onChange={(event) =>
                updateFilter("startDate", event.target.value)
              }
            />
          </label>
          <label>
            Ingreso hasta
            <input
              name="end-date-filter"
              type="date"
              value={filters.endDate}
              onChange={(event) => updateFilter("endDate", event.target.value)}
            />
          </label>
        </div>
      </details>

      {critical.length > 0 && (
        <aside
          className={styles.alertPanel}
          aria-label="Alertas demostrativas de plazo"
        >
          <AlertTriangle aria-hidden="true" size={20} />
          <div>
            <strong>
              {critical.length}{" "}
              {critical.length === 1
                ? "expediente requiere"
                : "expedientes requieren"}{" "}
              revisión de plazo
            </strong>
            <p>
              Superan 30 días en la regla demostrativa. La decisión real exige
              validación jurídica.
            </p>
          </div>
        </aside>
      )}

      <div className={styles.resultBar} aria-live="polite">
        <span>
          <Filter aria-hidden="true" size={15} /> {vehicles.length} de{" "}
          {allVehicles.length} registros
        </span>
        <small>Fecha de referencia demo: {formatDate(DEMO_TODAY)}</small>
      </div>

      {vehicles.length === 0 ? (
        <div className={styles.emptyState}>
          <Search aria-hidden="true" size={25} />
          <h3>Sin coincidencias</h3>
          <p>Ajusta la búsqueda o limpia los filtros.</p>
        </div>
      ) : (
        <>
          <ul
            className={styles.mobileCards}
            aria-label="Resultados de custodia"
          >
            {vehicles.map((vehicle) => {
              const days = getDaysInCustody(vehicle.entryDate, DEMO_TODAY);
              return (
                <li key={vehicle.id}>
                  <article className={styles.vehicleCard}>
                    <div className={styles.cardTop}>
                      <span className={styles.plate}>{vehicle.plate}</span>
                      <StatusBadge status={vehicle.status} />
                    </div>
                    <h3>
                      {vehicle.brand} {vehicle.model}
                    </h3>
                    <p>{vehicle.entity}</p>
                    <dl>
                      <div>
                        <dt>Ingreso</dt>
                        <dd>{formatDate(vehicle.entryDate)}</dd>
                      </div>
                      <div>
                        <dt>Permanencia</dt>
                        <dd>{days} días</dd>
                      </div>
                    </dl>
                    <button
                      className={styles.cardAction}
                      type="button"
                      onClick={() => onOpen(vehicle.id)}
                      aria-label={`Abrir detalle de ${vehicle.plate}`}
                    >
                      Revisar expediente
                    </button>
                  </article>
                </li>
              );
            })}
          </ul>

          <div className={styles.desktopTableWrap}>
            <table className={styles.vehicleTable}>
              <caption className={styles.srOnly}>
                Vehículos en custodia demostrativa
              </caption>
              <thead>
                <tr>
                  <th>Vehículo</th>
                  <th>Ingreso</th>
                  <th>Entidad</th>
                  <th>Permanencia</th>
                  <th>Estado</th>
                  <th>
                    <span className={styles.srOnly}>Acción</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((vehicle) => (
                  <tr key={vehicle.id}>
                    <td>
                      <span className={styles.plate}>{vehicle.plate}</span>
                      <strong>
                        {vehicle.brand} {vehicle.model}
                      </strong>
                      <small>{vehicle.id}</small>
                    </td>
                    <td>
                      <CalendarDays aria-hidden="true" size={15} />{" "}
                      {formatDate(vehicle.entryDate)}
                    </td>
                    <td>{vehicle.entity}</td>
                    <td>
                      <strong>
                        {getDaysInCustody(vehicle.entryDate, DEMO_TODAY)} días
                      </strong>
                    </td>
                    <td>
                      <StatusBadge status={vehicle.status} />
                    </td>
                    <td>
                      <button
                        className={styles.tableAction}
                        type="button"
                        onClick={() => onOpen(vehicle.id)}
                        aria-label={`Abrir detalle de ${vehicle.plate}`}
                      >
                        Ver detalle
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
