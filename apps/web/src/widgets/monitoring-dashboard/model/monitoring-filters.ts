import type {
  CategoryId,
  MonitoringEvent,
  PeriodPreset,
  Priority,
  WorkflowStatus,
} from "./monitoring-data";
import { REFERENCE_DATE, categoryById } from "./monitoring-data";

export interface DashboardFilters {
  readonly query: string;
  readonly categories: ReadonlySet<CategoryId>;
  readonly subtype: string | "all";
  readonly status: WorkflowStatus | "all";
  readonly priority: Priority | "all";
  readonly dateFrom: string;
  readonly dateTo: string;
}

const longDateFormatter = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Santiago",
});

const shortDateFormatter = new Intl.DateTimeFormat("es-CL", {
  day: "2-digit",
  month: "short",
  timeZone: "America/Santiago",
});

const numberFormatter = new Intl.NumberFormat("es-CL");

function dateAtLocalNoon(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00-04:00`);
}

function shiftIsoDate(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-CL")
    .trim();
}

export function getPeriodRange(preset: Exclude<PeriodPreset, "custom">): {
  dateFrom: string;
  dateTo: string;
} {
  if (preset === "yesterday") {
    const yesterday = shiftIsoDate(REFERENCE_DATE, -1);
    return { dateFrom: yesterday, dateTo: yesterday };
  }
  const days = preset === "today" ? 0 : preset === "7d" ? 6 : 29;
  return {
    dateFrom: shiftIsoDate(REFERENCE_DATE, -days),
    dateTo: REFERENCE_DATE,
  };
}

export function getPreviousPeriodRange(
  dateFrom: string,
  dateTo: string,
): {
  dateFrom: string;
  dateTo: string;
} {
  const start = new Date(`${dateFrom}T00:00:00Z`).valueOf();
  const end = new Date(`${dateTo}T00:00:00Z`).valueOf();
  const inclusiveDays = Math.max(1, Math.round((end - start) / 86_400_000) + 1);
  return {
    dateFrom: shiftIsoDate(dateFrom, -inclusiveDays),
    dateTo: shiftIsoDate(dateFrom, -1),
  };
}

export function formatLongDate(isoDate: string): string {
  return longDateFormatter.format(dateAtLocalNoon(isoDate));
}

export function formatShortDate(isoDate: string): string {
  return shortDateFormatter.format(dateAtLocalNoon(isoDate));
}

export function formatCount(value: number): string {
  return numberFormatter.format(value);
}

export function filterEvents(
  events: readonly MonitoringEvent[],
  filters: DashboardFilters,
): MonitoringEvent[] {
  const query = normalizeSearch(filters.query);

  return events.filter((event) => {
    if (event.date < filters.dateFrom || event.date > filters.dateTo)
      return false;
    if (!filters.categories.has(event.category)) return false;
    if (filters.subtype !== "all" && event.subtype !== filters.subtype)
      return false;
    if (filters.status !== "all" && event.status !== filters.status)
      return false;
    if (filters.priority !== "all" && event.priority !== filters.priority)
      return false;
    if (!query) return true;

    const searchable = normalizeSearch(
      [
        event.subtype,
        categoryById(event.category).label,
        event.zone,
        event.location,
        event.streets,
        event.description,
        event.unit,
        event.source,
      ].join(" "),
    );

    return searchable.includes(query);
  });
}

export function countByHour(
  events: readonly MonitoringEvent[],
): readonly number[] {
  const counts = Array.from({ length: 24 }, () => 0);
  for (const event of events) {
    const hour = Number.parseInt(event.time.slice(0, 2), 10);
    if (Number.isInteger(hour) && hour >= 0 && hour <= 23) {
      counts[hour] = (counts[hour] ?? 0) + 1;
    }
  }
  return counts;
}
