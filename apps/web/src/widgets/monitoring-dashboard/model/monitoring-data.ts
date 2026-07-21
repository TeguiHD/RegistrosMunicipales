export type CategoryId =
  | "policial"
  | "emergencia"
  | "transito"
  | "rina"
  | "vertedero"
  | "situacion-calle"
  | "alumbrado"
  | "infraestructura";

export type WorkflowStatus =
  | "pendiente"
  | "en-camino"
  | "en-progreso"
  | "finalizado"
  | "cancelado"
  | "derivado";

export type Priority = "alta" | "media" | "baja";
export type PeriodPreset = "today" | "yesterday" | "7d" | "30d" | "custom";

export interface DemonstrationVehicle {
  readonly type: string;
  readonly internalCode: string;
  readonly model: string;
  readonly color: string;
}

export interface MonitoringEvent {
  readonly id: string;
  readonly date: string;
  readonly time: string;
  readonly category: CategoryId;
  readonly subtype: string;
  readonly zone: string;
  readonly location: string;
  readonly streets: string;
  readonly description: string;
  readonly priority: Priority;
  readonly status: WorkflowStatus;
  readonly unit: string;
  readonly source: string;
  readonly derivation?: string;
  readonly vehicle?: DemonstrationVehicle;
  readonly responseMinutes?: number;
  readonly mapX: number;
  readonly mapY: number;
}

export interface CategoryDefinition {
  readonly id: CategoryId;
  readonly label: string;
  readonly shortLabel: string;
  readonly marker: string;
  readonly color: string;
  readonly foreground: string;
}

export interface WorkflowDefinition {
  readonly id: WorkflowStatus;
  readonly label: string;
  readonly color: string;
}

export const REFERENCE_DATE = "2026-07-20";

export const CATEGORIES: readonly CategoryDefinition[] = [
  {
    id: "policial",
    label: "Policial",
    shortLabel: "Policial",
    marker: "P",
    color: "var(--category-policial, hsl(217 88% 42%))",
    foreground: "var(--category-policial-on, hsl(0 0% 100%))",
  },
  {
    id: "emergencia",
    label: "Emergencia 1520",
    shortLabel: "1520",
    marker: "E",
    color: "var(--category-emergencia, hsl(355 78% 48%))",
    foreground: "var(--category-emergencia-on, hsl(0 0% 100%))",
  },
  {
    id: "transito",
    label: "Tránsito",
    shortLabel: "Tránsito",
    marker: "T",
    color: "var(--category-transito, hsl(280 60% 48%))",
    foreground: "var(--category-transito-on, hsl(0 0% 100%))",
  },
  {
    id: "rina",
    label: "Riña",
    shortLabel: "Riña",
    marker: "R",
    color: "var(--category-rina, hsl(15 72% 45%))",
    foreground: "var(--category-rina-on, hsl(0 0% 100%))",
  },
  {
    id: "vertedero",
    label: "Vertedero",
    shortLabel: "Vertedero",
    marker: "V",
    color: "var(--category-vertedero, hsl(32 92% 42%))",
    foreground: "var(--category-vertedero-on, hsl(20 14% 10%))",
  },
  {
    id: "situacion-calle",
    label: "Situación de calle",
    shortLabel: "Sit. calle",
    marker: "C",
    color: "var(--category-situacion-calle, hsl(190 70% 38%))",
    foreground: "var(--category-situacion-calle-on, hsl(20 14% 10%))",
  },
  {
    id: "alumbrado",
    label: "Alumbrado público",
    shortLabel: "Alumbrado",
    marker: "A",
    color: "var(--category-alumbrado, hsl(48 90% 45%))",
    foreground: "var(--category-alumbrado-on, hsl(20 14% 10%))",
  },
  {
    id: "infraestructura",
    label: "Infraestructura",
    shortLabel: "Infraestructura",
    marker: "I",
    color: "var(--category-infraestructura, hsl(0 0% 38%))",
    foreground: "var(--category-infraestructura-on, hsl(0 0% 100%))",
  },
] as const;

export const WORKFLOW: readonly WorkflowDefinition[] = [
  {
    id: "pendiente",
    label: "Pendiente",
    color: "var(--workflow-pendiente, hsl(30 6% 48%))",
  },
  {
    id: "en-camino",
    label: "En camino",
    color: "var(--workflow-en-camino, hsl(217 76% 46%))",
  },
  {
    id: "en-progreso",
    label: "En progreso",
    color: "var(--workflow-en-progreso, hsl(38 85% 42%))",
  },
  {
    id: "finalizado",
    label: "Finalizado",
    color: "var(--workflow-finalizado, hsl(145 60% 36%))",
  },
  {
    id: "cancelado",
    label: "Cancelado",
    color: "var(--workflow-cancelado, hsl(0 0% 42%))",
  },
  {
    id: "derivado",
    label: "Derivado",
    color: "var(--workflow-derivado, hsl(280 52% 44%))",
  },
] as const;

export const PRIORITY_LABELS: Readonly<Record<Priority, string>> = {
  alta: "Alta",
  media: "Media",
  baja: "Baja",
};

export function categoryById(id: CategoryId): CategoryDefinition {
  const category = CATEGORIES.find((candidate) => candidate.id === id);
  if (!category) throw new Error(`Categoría de monitoreo no definida: ${id}`);
  return category;
}

export function workflowById(id: WorkflowStatus): WorkflowDefinition {
  const workflow = WORKFLOW.find((candidate) => candidate.id === id);
  if (!workflow) throw new Error(`Estado operativo no definido: ${id}`);
  return workflow;
}
