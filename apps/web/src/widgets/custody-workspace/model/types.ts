import type { CustodyStatus } from "./status-contract";

export type { CustodyStatus } from "./status-contract";

export type CustodyView = "list" | "new" | "detail" | "stats";

export type AttachmentMetadata = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
};

export type TimelineEvent = {
  id: string;
  date: string;
  title: string;
  detail: string;
};

export type CustodyVehicle = {
  id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  color: string;
  vehicleType: string;
  entryDate: string;
  entity: string;
  transferMethod: string;
  reason: string;
  actNumber: string;
  infractionNumber: string;
  status: CustodyStatus;
  observations: string;
  ownerAlias: string;
  ownerReference: string;
  paymentReference: string;
  paymentDate: string;
  deliveryDate: string;
  isAnnulled: boolean;
  annulledAt: string;
  annulmentReason: string;
  attachments: AttachmentMetadata[];
  timeline: TimelineEvent[];
};

export type VehicleDraft = Omit<CustodyVehicle, "id" | "timeline">;

export type CustodyFilters = {
  query: string;
  status: CustodyStatus | "Todos";
  entity: string | "Todas";
  startDate: string;
  endDate: string;
};

export type DraftErrors = Partial<Record<keyof VehicleDraft, string>>;

export type TransitionResult = { ok: true } | { ok: false; reason: string };
