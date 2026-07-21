"use client";

import { useEffect, useMemo, useState } from "react";
import { Database, Info } from "lucide-react";
import type {
  CategoryId,
  MonitoringEvent,
  PeriodPreset,
  Priority,
  WorkflowStatus,
} from "../model/monitoring-data";
import { CATEGORIES, REFERENCE_DATE } from "../model/monitoring-data";
import { DEMO_EVENTS } from "../model/demo-events";
import {
  filterEvents,
  formatLongDate,
  formatShortDate,
  getPeriodRange,
  getPreviousPeriodRange,
} from "../model/monitoring-filters";
import {
  decodeDashboardQuery,
  encodeDashboardQuery,
} from "../model/monitoring-query";
import { DashboardAnalytics } from "./dashboard-analytics";
import { FilterControls, PeriodControls } from "./dashboard-controls";
import { DashboardKpis } from "./dashboard-kpis";
import { OperationsView } from "./operations-view";
import styles from "./monitoring-dashboard.module.css";

interface MonitoringDashboardProps {
  readonly events?: readonly MonitoringEvent[];
  readonly isLoading?: boolean;
}

const ALL_CATEGORIES = new Set<CategoryId>(
  CATEGORIES.map((category) => category.id),
);
const DEFAULT_RANGE = getPeriodRange("today");

function DashboardLoading() {
  return (
    <div
      className={styles.loading}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className={styles.loadingMark} aria-hidden="true" />
      <strong>Preparando vista operativa</strong>
      <span>Cargando eventos y resúmenes del período.</span>
    </div>
  );
}

export function MonitoringDashboard({
  events = DEMO_EVENTS,
  isLoading = false,
}: MonitoringDashboardProps = {}) {
  const [query, setQuery] = useState("");
  const [categories, setCategories] = useState<ReadonlySet<CategoryId>>(
    () => new Set(ALL_CATEGORIES),
  );
  const [subtype, setSubtype] = useState<string | "all">("all");
  const [status, setStatus] = useState<WorkflowStatus | "all">("all");
  const [priority, setPriority] = useState<Priority | "all">("all");
  const [period, setPeriod] = useState<PeriodPreset>("today");
  const [dateFrom, setDateFrom] = useState(DEFAULT_RANGE.dateFrom);
  const [dateTo, setDateTo] = useState(DEFAULT_RANGE.dateTo);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showMarkers, setShowMarkers] = useState(true);
  const [showDensity, setShowDensity] = useState(false);
  const [urlReady, setUrlReady] = useState(false);

  useEffect(() => {
    const decoded = decodeDashboardQuery(window.location.search);
    if (decoded.categories !== undefined) setCategories(decoded.categories);
    if (decoded.subtype !== undefined) setSubtype(decoded.subtype);
    if (decoded.status !== undefined) setStatus(decoded.status);
    if (decoded.priority !== undefined) setPriority(decoded.priority);
    if (decoded.selectedHour !== undefined)
      setSelectedHour(decoded.selectedHour);
    if (decoded.showMarkers !== undefined) setShowMarkers(decoded.showMarkers);
    if (decoded.showDensity !== undefined) setShowDensity(decoded.showDensity);
    if (decoded.compareEnabled !== undefined)
      setCompareEnabled(decoded.compareEnabled);

    if (decoded.period && decoded.period !== "custom") {
      const range = getPeriodRange(decoded.period);
      setPeriod(decoded.period);
      setDateFrom(range.dateFrom);
      setDateTo(range.dateTo);
    } else if (
      decoded.period === "custom" &&
      decoded.dateFrom &&
      decoded.dateTo
    ) {
      setPeriod("custom");
      setDateFrom(decoded.dateFrom);
      setDateTo(decoded.dateTo);
    }
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const search = encodeDashboardQuery({
      categories,
      subtype,
      status,
      priority,
      period,
      dateFrom,
      dateTo,
      selectedHour,
      compareEnabled,
      showMarkers,
      showDensity,
    });
    // La ruta operativa conserva únicamente la allow-list codificada arriba;
    // se descartan también fragments desconocidos que podrían contener PII.
    const nextUrl = `${window.location.pathname}${search ? `?${search}` : ""}`;
    window.history.replaceState(window.history.state, "", nextUrl);
  }, [
    categories,
    compareEnabled,
    dateFrom,
    dateTo,
    period,
    priority,
    selectedHour,
    showDensity,
    showMarkers,
    status,
    subtype,
    urlReady,
  ]);

  const periodEvents = useMemo(
    () =>
      events.filter((event) => event.date >= dateFrom && event.date <= dateTo),
    [dateFrom, dateTo, events],
  );
  const subtypeOptions = useMemo(
    () =>
      [...new Set(events.map((event) => event.subtype))].sort((left, right) =>
        left.localeCompare(right, "es-CL"),
      ),
    [events],
  );
  const categoryCounts = useMemo(
    () =>
      Object.fromEntries(
        CATEGORIES.map((category) => [
          category.id,
          periodEvents.filter((event) => event.category === category.id).length,
        ]),
      ) as Record<CategoryId, number>,
    [periodEvents],
  );
  const scopedEvents = useMemo(
    () =>
      filterEvents(events, {
        query,
        categories,
        subtype,
        status,
        priority,
        dateFrom,
        dateTo,
      }),
    [categories, dateFrom, dateTo, events, priority, query, status, subtype],
  );
  const visibleEvents = useMemo(
    () =>
      selectedHour === null
        ? scopedEvents
        : scopedEvents.filter(
            (event) =>
              Number.parseInt(event.time.slice(0, 2), 10) === selectedHour,
          ),
    [scopedEvents, selectedHour],
  );
  const comparisonRange = useMemo(
    () => getPreviousPeriodRange(dateFrom, dateTo),
    [dateFrom, dateTo],
  );
  const comparisonScopedEvents = useMemo(
    () =>
      filterEvents(events, {
        query,
        categories,
        subtype,
        status,
        priority,
        dateFrom: comparisonRange.dateFrom,
        dateTo: comparisonRange.dateTo,
      }),
    [categories, comparisonRange, events, priority, query, status, subtype],
  );
  const comparisonEvents = useMemo(
    () =>
      selectedHour === null
        ? comparisonScopedEvents
        : comparisonScopedEvents.filter(
            (event) =>
              Number.parseInt(event.time.slice(0, 2), 10) === selectedHour,
          ),
    [comparisonScopedEvents, selectedHour],
  );
  const compareLabel = `Vs. ${formatShortDate(comparisonRange.dateFrom)}${comparisonRange.dateFrom === comparisonRange.dateTo ? "" : ` — ${formatShortDate(comparisonRange.dateTo)}`}`;
  const isDirty =
    query !== "" ||
    categories.size !== CATEGORIES.length ||
    subtype !== "all" ||
    status !== "all" ||
    priority !== "all" ||
    period !== "today" ||
    selectedHour !== null ||
    compareEnabled;

  function resetSelection() {
    setSelectedId(null);
  }

  function changePreset(nextPeriod: Exclude<PeriodPreset, "custom">) {
    const range = getPeriodRange(nextPeriod);
    setPeriod(nextPeriod);
    setDateFrom(range.dateFrom);
    setDateTo(range.dateTo);
    setSelectedHour(null);
    resetSelection();
  }

  function changeDateFrom(value: string) {
    if (!value) return;
    setPeriod("custom");
    setDateFrom(value);
    if (value > dateTo) setDateTo(value);
    setSelectedHour(null);
    resetSelection();
  }

  function changeDateTo(value: string) {
    if (!value) return;
    setPeriod("custom");
    setDateTo(value);
    if (value < dateFrom) setDateFrom(value);
    setSelectedHour(null);
    resetSelection();
  }

  function toggleCategory(category: CategoryId) {
    setCategories((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
    resetSelection();
  }

  function clearFilters() {
    setQuery("");
    setCategories(new Set(ALL_CATEGORIES));
    setSubtype("all");
    setStatus("all");
    setPriority("all");
    setPeriod("today");
    setDateFrom(DEFAULT_RANGE.dateFrom);
    setDateTo(DEFAULT_RANGE.dateTo);
    setSelectedHour(null);
    setCompareEnabled(false);
    resetSelection();
  }

  return (
    <section className={styles.shell} aria-labelledby="monitor-title">
      <header className={styles.pageIntro}>
        <div>
          <p className={styles.eyebrow}>Operación territorial</p>
          <h1 id="monitor-title">Centro de monitoreo</h1>
          <p className={styles.introCopy}>
            Alertas urbanas, actividad territorial y flujo de atención en una
            sola vista.
          </p>
        </div>
        <div className={styles.sourceBlock}>
          <span className={styles.demoBadge}>
            <Database aria-hidden="true" />
            Datos de demostración
          </span>
          <span>
            <Info aria-hidden="true" />
            Referencia: {formatLongDate(REFERENCE_DATE)}
          </span>
        </div>
      </header>

      {isLoading ? (
        <DashboardLoading />
      ) : (
        <>
          <PeriodControls
            period={period}
            dateFrom={dateFrom}
            dateTo={dateTo}
            compareEnabled={compareEnabled}
            compareLabel={compareLabel}
            onPresetChange={changePreset}
            onDateFromChange={changeDateFrom}
            onDateToChange={changeDateTo}
            onCompareToggle={() => setCompareEnabled((current) => !current)}
          />

          <DashboardKpis
            currentEvents={visibleEvents}
            comparisonEvents={comparisonEvents}
            compareEnabled={compareEnabled}
          />

          <FilterControls
            query={query}
            categories={CATEGORIES}
            selectedCategories={categories}
            categoryCounts={categoryCounts}
            subtype={subtype}
            subtypeOptions={subtypeOptions}
            status={status}
            priority={priority}
            isDirty={isDirty}
            onQueryChange={(value) => {
              setQuery(value);
              resetSelection();
            }}
            onCategoryToggle={toggleCategory}
            onSubtypeChange={(value) => {
              setSubtype(value);
              resetSelection();
            }}
            onStatusChange={(value) => {
              setStatus(value);
              resetSelection();
            }}
            onPriorityChange={(value) => {
              setPriority(value);
              resetSelection();
            }}
            onClear={clearFilters}
          />

          <OperationsView
            events={visibleEvents}
            selectedId={selectedId}
            showMarkers={showMarkers}
            showDensity={showDensity}
            onSelect={setSelectedId}
            onClearSelection={resetSelection}
            onShowMarkersChange={setShowMarkers}
            onShowDensityChange={setShowDensity}
          />

          <DashboardAnalytics
            scopedEvents={scopedEvents}
            visibleEvents={visibleEvents}
            selectedHour={selectedHour}
            onHourChange={(hour) => {
              setSelectedHour(hour);
              resetSelection();
            }}
          />
        </>
      )}
    </section>
  );
}
