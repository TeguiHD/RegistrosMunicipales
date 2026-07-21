import type { CSSProperties } from "react";
import {
  CalendarDays,
  GitCompareArrows,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import type {
  CategoryDefinition,
  CategoryId,
  PeriodPreset,
  Priority,
  WorkflowStatus,
} from "../model/monitoring-data";
import { PRIORITY_LABELS, WORKFLOW } from "../model/monitoring-data";
import { formatLongDate } from "../model/monitoring-filters";
import styles from "./dashboard-controls.module.css";

interface PeriodControlsProps {
  readonly period: PeriodPreset;
  readonly dateFrom: string;
  readonly dateTo: string;
  readonly compareEnabled: boolean;
  readonly compareLabel: string;
  readonly onPresetChange: (period: Exclude<PeriodPreset, "custom">) => void;
  readonly onDateFromChange: (date: string) => void;
  readonly onDateToChange: (date: string) => void;
  readonly onCompareToggle: () => void;
}

interface FilterControlsProps {
  readonly query: string;
  readonly categories: readonly CategoryDefinition[];
  readonly selectedCategories: ReadonlySet<CategoryId>;
  readonly categoryCounts: Readonly<Record<CategoryId, number>>;
  readonly subtype: string | "all";
  readonly subtypeOptions: readonly string[];
  readonly status: WorkflowStatus | "all";
  readonly priority: Priority | "all";
  readonly isDirty: boolean;
  readonly onQueryChange: (query: string) => void;
  readonly onCategoryToggle: (category: CategoryId) => void;
  readonly onSubtypeChange: (subtype: string | "all") => void;
  readonly onStatusChange: (status: WorkflowStatus | "all") => void;
  readonly onPriorityChange: (priority: Priority | "all") => void;
  readonly onClear: () => void;
}

const PRESETS: readonly {
  id: Exclude<PeriodPreset, "custom">;
  label: string;
}[] = [
  { id: "today", label: "Hoy" },
  { id: "yesterday", label: "Ayer" },
  { id: "7d", label: "7 días" },
  { id: "30d", label: "30 días" },
];

export function PeriodControls({
  period,
  dateFrom,
  dateTo,
  compareEnabled,
  compareLabel,
  onPresetChange,
  onDateFromChange,
  onDateToChange,
  onCompareToggle,
}: PeriodControlsProps) {
  return (
    <section
      className={styles.periodPanel}
      aria-labelledby="monitor-period-title"
    >
      <div className={styles.periodHeading}>
        <CalendarDays aria-hidden="true" />
        <div>
          <h2 id="monitor-period-title">Período de consulta</h2>
          <p>
            {formatLongDate(dateFrom)}
            {dateFrom === dateTo ? "" : ` — ${formatLongDate(dateTo)}`}
          </p>
        </div>
      </div>

      <div className={styles.periodActions}>
        <div
          className={styles.presetGroup}
          role="group"
          aria-label="Rangos rápidos"
        >
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={period === preset.id}
              className={
                period === preset.id ? styles.controlActive : undefined
              }
              onClick={() => onPresetChange(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className={styles.dateRange}>
          <label>
            <span>Desde</span>
            <input
              type="date"
              name="monitorDateFrom"
              autoComplete="off"
              value={dateFrom}
              max={dateTo}
              onChange={(event) => onDateFromChange(event.currentTarget.value)}
            />
          </label>
          <span aria-hidden="true" className={styles.dateArrow}>
            →
          </span>
          <label>
            <span>Hasta</span>
            <input
              type="date"
              name="monitorDateTo"
              autoComplete="off"
              value={dateTo}
              min={dateFrom}
              onChange={(event) => onDateToChange(event.currentTarget.value)}
            />
          </label>
        </div>
        <button
          type="button"
          aria-pressed={compareEnabled}
          className={`${styles.compareButton} ${compareEnabled ? styles.controlActive : ""}`}
          onClick={onCompareToggle}
        >
          <GitCompareArrows aria-hidden="true" />
          {compareEnabled ? compareLabel : "Comparar período"}
        </button>
      </div>
    </section>
  );
}

export function FilterControls({
  query,
  categories,
  selectedCategories,
  categoryCounts,
  subtype,
  subtypeOptions,
  status,
  priority,
  isDirty,
  onQueryChange,
  onCategoryToggle,
  onSubtypeChange,
  onStatusChange,
  onPriorityChange,
  onClear,
}: FilterControlsProps) {
  return (
    <section
      className={styles.filterPanel}
      aria-labelledby="monitor-filters-title"
    >
      <div className={styles.filterHeader}>
        <div className={styles.filterTitle}>
          <SlidersHorizontal aria-hidden="true" />
          <h2 id="monitor-filters-title">Filtros operativos</h2>
        </div>
        <button
          className={styles.clearButton}
          type="button"
          onClick={onClear}
          disabled={!isDirty}
        >
          <RotateCcw aria-hidden="true" />
          Limpiar filtros
        </button>
      </div>

      <label className={styles.searchField}>
        <span>Buscar eventos</span>
        <span className={styles.inputFrame}>
          <Search aria-hidden="true" />
          <input
            type="search"
            name="monitorSearch"
            autoComplete="off"
            value={query}
            placeholder="Zona, calle, tipo, unidad o descripción…"
            onChange={(event) => onQueryChange(event.currentTarget.value)}
          />
        </span>
      </label>

      <fieldset className={styles.categoryFieldset}>
        <legend>Categorías</legend>
        <div className={styles.categoryScroller}>
          {categories.map((category) => {
            const isSelected = selectedCategories.has(category.id);
            return (
              <button
                key={category.id}
                type="button"
                aria-label={`Filtrar categoría ${category.label}`}
                aria-pressed={isSelected}
                className={isSelected ? styles.categoryActive : undefined}
                style={{ "--chip-color": category.color } as CSSProperties}
                onClick={() => onCategoryToggle(category.id)}
              >
                <span className={styles.categoryDot} aria-hidden="true" />
                {category.shortLabel}
                <span className={styles.categoryCount}>
                  {categoryCounts[category.id]}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className={styles.selectGrid}>
        <label>
          <span>Subtipo</span>
          <select
            aria-label="Filtrar por subtipo"
            name="monitorSubtype"
            autoComplete="off"
            value={subtype}
            onChange={(event) => onSubtypeChange(event.currentTarget.value)}
          >
            <option value="all">Todos los subtipos</option>
            {subtypeOptions.map((value) => (
              <option value={value} key={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Estado</span>
          <select
            aria-label="Filtrar por estado"
            name="monitorStatus"
            autoComplete="off"
            value={status}
            onChange={(event) =>
              onStatusChange(
                event.currentTarget.value as WorkflowStatus | "all",
              )
            }
          >
            <option value="all">Todos los estados</option>
            {WORKFLOW.map((workflow) => (
              <option value={workflow.id} key={workflow.id}>
                {workflow.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Prioridad</span>
          <select
            aria-label="Filtrar por prioridad"
            name="monitorPriority"
            autoComplete="off"
            value={priority}
            onChange={(event) =>
              onPriorityChange(event.currentTarget.value as Priority | "all")
            }
          >
            <option value="all">Todas las prioridades</option>
            {(Object.keys(PRIORITY_LABELS) as Priority[]).map((value) => (
              <option value={value} key={value}>
                {PRIORITY_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}
