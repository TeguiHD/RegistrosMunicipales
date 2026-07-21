import type {
  CustodyFilters,
  CustodyStatus,
  CustodyVehicle,
  DraftErrors,
  TransitionResult,
  VehicleDraft,
} from "./types";
import { TRANSITION_TARGETS } from "./status-contract";

const PLATE_PATTERN = /^(?:[A-Z]{4}\d{2}|[A-Z]{2}\d{4})$/;

export function normalizePlate(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
}

export function getDaysInCustody(entryDate: string, today: string) {
  const start = Date.parse(`${entryDate}T00:00:00Z`);
  const end = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.floor((end - start) / 86_400_000));
}

export function validateVehicleDraft(draft: VehicleDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!PLATE_PATTERN.test(normalizePlate(draft.plate))) {
    errors.plate = "Use 4 letras y 2 números, o 2 letras y 4 números.";
  }
  if (!draft.brand.trim()) errors.brand = "Ingrese la marca.";
  if (!draft.model.trim()) errors.model = "Ingrese el modelo.";
  if (!draft.vehicleType)
    errors.vehicleType = "Seleccione el tipo de vehículo.";
  if (!draft.entryDate) errors.entryDate = "Ingrese la fecha de ingreso.";
  if (!draft.entity) errors.entity = "Seleccione la entidad solicitante.";
  if (!draft.transferMethod)
    errors.transferMethod = "Seleccione el método de traslado.";
  if (!draft.reason.trim()) errors.reason = "Describa el motivo de retención.";
  if (!draft.actNumber.trim())
    errors.actNumber = "Ingrese una referencia de acta ficticia.";
  if (draft.year < 1900 || draft.year > 2027)
    errors.year = "Ingrese un año válido.";
  if (draft.paymentReference && !draft.paymentDate)
    errors.paymentDate = "Indique la fecha del pago ficticio.";
  if (
    draft.status === "Entregado" &&
    draft.deliveryDate &&
    !draft.paymentReference
  )
    errors.deliveryDate = "La entrega requiere un pago ficticio registrado.";
  return errors;
}

export function filterVehicles(
  vehicles: CustodyVehicle[],
  filters: CustodyFilters,
) {
  const query = filters.query.trim().toLocaleLowerCase("es");
  return vehicles.filter((vehicle) => {
    const haystack = [
      vehicle.id,
      vehicle.plate,
      vehicle.brand,
      vehicle.model,
      vehicle.actNumber,
      vehicle.infractionNumber,
    ]
      .join(" ")
      .toLocaleLowerCase("es");
    return (
      (!query || haystack.includes(query)) &&
      (filters.status === "Todos" || vehicle.status === filters.status) &&
      (filters.entity === "Todas" || vehicle.entity === filters.entity) &&
      (!filters.startDate || vehicle.entryDate >= filters.startDate) &&
      (!filters.endDate || vehicle.entryDate <= filters.endDate)
    );
  });
}

export function canTransition(
  vehicle: CustodyVehicle,
  target: CustodyStatus,
  today: string,
): TransitionResult {
  if (vehicle.status === target)
    return { ok: false, reason: "El registro ya tiene ese estado." };
  if (vehicle.isAnnulled) {
    return {
      ok: false,
      reason: "Un registro anulado no admite nuevas transiciones.",
    };
  }
  if (isTerminalStatus(vehicle.status)) {
    return {
      ok: false,
      reason: "Un estado final no puede modificarse en la demostración.",
    };
  }
  if (!TRANSITION_TARGETS[vehicle.status].includes(target)) {
    return {
      ok: false,
      reason: "La transición solicitada no está permitida.",
    };
  }
  if (target === "Apto para remate") {
    if (getDaysInCustody(vehicle.entryDate, today) < 30) {
      return {
        ok: false,
        reason:
          "Se requieren al menos 30 días de custodia en esta regla demostrativa.",
      };
    }
  }
  if (target === "Entregado") {
    if (!vehicle.paymentReference || !vehicle.paymentDate) {
      return {
        ok: false,
        reason: "Registre primero un pago ficticio con su fecha.",
      };
    }
  }
  return { ok: true };
}

export function isTerminalStatus(status: CustodyStatus) {
  return TRANSITION_TARGETS[status].length === 0;
}

function csvCell(value: string | number) {
  let text = String(value ?? "");
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildCustodyCsv(vehicles: CustodyVehicle[], today: string) {
  const headers = [
    "ID demo",
    "Patente",
    "Marca",
    "Modelo",
    "Año",
    "Tipo",
    "Ingreso",
    "Días",
    "Entidad",
    "Estado",
    "Acta",
    "Infracción",
    "Pago",
    "Fecha pago",
    "Entrega",
    "Anulado",
    "Motivo anulación",
    "Propietario ficticio",
    "Observaciones",
  ];
  const rows = vehicles.map((vehicle) => [
    vehicle.id,
    vehicle.plate,
    vehicle.brand,
    vehicle.model,
    vehicle.year,
    vehicle.vehicleType,
    vehicle.entryDate,
    getDaysInCustody(vehicle.entryDate, today),
    vehicle.entity,
    vehicle.status,
    vehicle.actNumber,
    vehicle.infractionNumber,
    vehicle.paymentReference,
    vehicle.paymentDate,
    vehicle.deliveryDate,
    vehicle.isAnnulled ? "Sí" : "No",
    vehicle.annulmentReason,
    vehicle.ownerAlias,
    vehicle.observations,
  ]);
  return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

export function nextDemoId(vehicles: CustodyVehicle[]) {
  const highest = vehicles.reduce((max, vehicle) => {
    const value = Number(vehicle.id.match(/(\d+)$/)?.[1] ?? 0);
    return Math.max(max, value);
  }, 0);
  return `CUST-DEMO-${String(highest + 1).padStart(3, "0")}`;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  return `${new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(bytes / 1024 / 1024)} MB`;
}
