export const ESTADOS_CUSTODIA = [
  "ingresado",
  "apto_remate",
  "entregado",
  "rematado",
  "dev_placa",
  "subasta",
] as const;

export type EstadoCustodia = (typeof ESTADOS_CUSTODIA)[number];

export const TRASLADO_POR = [
  "municipio",
  "grua",
  "carabineros",
  "licitacion",
  "investigaciones",
] as const;

export type TrasladoPor = (typeof TRASLADO_POR)[number];

/** Transiciones válidas. Los estados terminales aparecen como clave con lista vacía. */
export const TRANSICIONES: Record<EstadoCustodia, readonly EstadoCustodia[]> = {
  ingresado: ["apto_remate", "entregado", "dev_placa"],
  apto_remate: ["subasta", "entregado", "dev_placa"],
  subasta: ["rematado", "entregado"],
  entregado: [],
  rematado: [],
  dev_placa: [],
};

export function esTransicionValida(desde: EstadoCustodia, hacia: EstadoCustodia): boolean {
  return TRANSICIONES[desde].includes(hacia);
}
