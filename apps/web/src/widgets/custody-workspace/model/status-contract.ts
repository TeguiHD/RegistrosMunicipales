import { TRANSICIONES, type EstadoCustodia } from "@plataforma/contracts";

export const STATUS_LABEL_BY_CODE = {
  ingresado: "Ingresado",
  apto_remate: "Apto para remate",
  subasta: "Subasta",
  rematado: "Rematado",
  entregado: "Entregado",
  dev_placa: "Devolución de placa",
} as const satisfies Record<EstadoCustodia, string>;

export type CustodyStatus = (typeof STATUS_LABEL_BY_CODE)[EstadoCustodia];

export const STATUS_OPTIONS = [
  "Ingresado",
  "Apto para remate",
  "Subasta",
  "Rematado",
  "Entregado",
  "Devolución de placa",
] as const satisfies readonly CustodyStatus[];

export const STATUS_CODE_BY_LABEL = Object.fromEntries(
  Object.entries(STATUS_LABEL_BY_CODE).map(([code, label]) => [label, code]),
) as Record<CustodyStatus, EstadoCustodia>;

export const TRANSITION_TARGETS = Object.fromEntries(
  STATUS_OPTIONS.map((label) => [
    label,
    TRANSICIONES[STATUS_CODE_BY_LABEL[label]].map(
      (code) => STATUS_LABEL_BY_CODE[code],
    ),
  ]),
  // Object.fromEntries pierde las claves literales y la lectura readonly del
  // valor; se reafirma el contrato exacto tras construirlo desde STATUS_OPTIONS.
) as unknown as Record<CustodyStatus, readonly CustodyStatus[]>;
