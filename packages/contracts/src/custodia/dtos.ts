import { z } from "zod";
import { patenteSchema } from "../chile/patente.js";
import { ESTADOS_CUSTODIA, TRASLADO_POR } from "./estado.js";

const uuid = z.uuid();

export const crearCustodiaSchema = z.object({
  nIngreso: z.number().int().nonnegative(),
  fechaIngreso: z.iso.datetime(),
  patente: patenteSchema.optional(),
  tipoId: uuid.optional(),
  marcaId: uuid.optional(),
  modeloId: uuid.optional(),
  colorId: uuid.optional(),
  anio: z.number().int().min(1900).max(2100).optional(),
  conLlave: z.boolean().optional(),
  nMotor: z.string().min(1).optional(),
  nChasis: z.string().min(1).optional(),
  entidadOrigenId: uuid.optional(),
  gruaId: uuid.optional(),
  trasladoPor: z.enum(TRASLADO_POR).optional(),
  juzgadoFiscaliaId: uuid.optional(),
  actaNumero: z.string().max(60).optional(),
  parteCitacion: z.string().max(120).optional(),
  motivoId: uuid.optional(),
  ubicacionPatio: z.string().max(60).optional(),
  observaciones: z.string().max(2000).optional(),
  alertaId: uuid.optional(),
  estadoActual: z.enum(ESTADOS_CUSTODIA).default("ingresado"),
});

export type CrearCustodia = z.infer<typeof crearCustodiaSchema>;

// Actualización: todo opcional salvo el control de concurrencia optimista.
export const actualizarCustodiaSchema = crearCustodiaSchema
  .partial()
  .extend({ version: z.number().int().nonnegative() });

export type ActualizarCustodia = z.infer<typeof actualizarCustodiaSchema>;
