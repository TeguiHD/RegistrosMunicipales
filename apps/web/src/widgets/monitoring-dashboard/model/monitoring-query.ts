import type {
  CategoryId,
  PeriodPreset,
  Priority,
  WorkflowStatus,
} from "./monitoring-data";
import { CATEGORIES, WORKFLOW } from "./monitoring-data";
import { DEMO_EVENTS } from "./demo-events";

export interface DashboardQueryState {
  readonly categories: ReadonlySet<CategoryId>;
  readonly subtype: string | "all";
  readonly status: WorkflowStatus | "all";
  readonly priority: Priority | "all";
  readonly period: PeriodPreset;
  readonly dateFrom: string;
  readonly dateTo: string;
  readonly selectedHour: number | null;
  readonly compareEnabled: boolean;
  readonly showMarkers: boolean;
  readonly showDensity: boolean;
}

export type DecodedDashboardQuery = Partial<{
  categories: ReadonlySet<CategoryId>;
  subtype: string | "all";
  status: WorkflowStatus | "all";
  priority: Priority | "all";
  period: PeriodPreset;
  dateFrom: string;
  dateTo: string;
  selectedHour: number | null;
  compareEnabled: boolean;
  showMarkers: boolean;
  showDensity: boolean;
}>;

const CATEGORY_IDS = new Set<CategoryId>(
  CATEGORIES.map((category) => category.id),
);
const WORKFLOW_IDS = new Set<WorkflowStatus>(
  WORKFLOW.map((workflow) => workflow.id),
);
const PRIORITIES = new Set<Priority>(["alta", "media", "baja"]);
const PRESETS = new Set<PeriodPreset>([
  "today",
  "yesterday",
  "7d",
  "30d",
  "custom",
]);
const SUBTYPES = new Set(DEMO_EVENTS.map((event) => event.subtype));

function isIsoDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function decodeDashboardQuery(search: string): DecodedDashboardQuery {
  const params = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const decoded: DecodedDashboardQuery = {};
  const categories = params.get("categories");
  if (categories === "none") {
    decoded.categories = new Set<CategoryId>();
  } else if (categories) {
    const valid = categories
      .split(",")
      .filter((value): value is CategoryId =>
        CATEGORY_IDS.has(value as CategoryId),
      );
    if (valid.length) decoded.categories = new Set(valid);
  }

  const subtype = params.get("subtype");
  if (subtype && SUBTYPES.has(subtype)) decoded.subtype = subtype;

  const status = params.get("status");
  if (status && WORKFLOW_IDS.has(status as WorkflowStatus)) {
    decoded.status = status as WorkflowStatus;
  }

  const priority = params.get("priority");
  if (priority && PRIORITIES.has(priority as Priority)) {
    decoded.priority = priority as Priority;
  }

  const period = params.get("range");
  if (period && PRESETS.has(period as PeriodPreset))
    decoded.period = period as PeriodPreset;

  const from = params.get("from");
  const to = params.get("to");
  if (isIsoDate(from) && isIsoDate(to) && from <= to) {
    decoded.period = "custom";
    decoded.dateFrom = from;
    decoded.dateTo = to;
  }

  const hour = params.get("hour");
  if (hour !== null && /^\d{1,2}$/.test(hour)) {
    const parsedHour = Number.parseInt(hour, 10);
    if (parsedHour >= 0 && parsedHour <= 23) decoded.selectedHour = parsedHour;
  }
  if (params.get("markers") === "0") decoded.showMarkers = false;
  if (params.get("density") === "1") decoded.showDensity = true;
  if (params.get("compare") === "1") decoded.compareEnabled = true;

  return decoded;
}

export function encodeDashboardQuery(state: DashboardQueryState): string {
  // Allow-list estricta: ninguna búsqueda libre ni parámetro ajeno llega a la URL.
  const params = new URLSearchParams();

  const selected = CATEGORIES.map((category) => category.id).filter((id) =>
    state.categories.has(id),
  );
  if (selected.length === 0) params.set("categories", "none");
  else if (selected.length !== CATEGORIES.length)
    params.set("categories", selected.join(","));

  if (state.subtype !== "all") params.set("subtype", state.subtype);
  if (state.status !== "all") params.set("status", state.status);
  if (state.priority !== "all") params.set("priority", state.priority);
  if (state.period !== "today") params.set("range", state.period);
  if (state.period === "custom") {
    params.set("from", state.dateFrom);
    params.set("to", state.dateTo);
  }
  if (state.selectedHour !== null)
    params.set("hour", String(state.selectedHour));
  if (!state.showMarkers) params.set("markers", "0");
  if (state.showDensity) params.set("density", "1");
  if (state.compareEnabled) params.set("compare", "1");

  return params.toString();
}
