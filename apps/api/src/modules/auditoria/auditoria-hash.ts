import { createHash } from "node:crypto";

export const HASH_VERSION_ACTUAL = 2 as const;
const MAX_JSON_DEPTH = 64;
const MAX_JSON_NODES = 10_000;
const MAX_JSON_BYTES = 64 * 1024;
const MAX_IDENTIDAD_LENGTH = 256;
const MAX_ACCION_LENGTH = 128;
const MAX_RECURSO_LENGTH = 512;

export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface EntradaAuditoria {
  accion: string;
  recurso: string;
  datos?: unknown;
  tenantId?: string;
  actorId?: string;
}

export interface EntradaAuditoriaNormalizada {
  accion: string;
  recurso: string;
  datos: JsonValue;
  tenantId: string | null;
  actorId: string | null;
}

export interface EntradaAuditoriaPersistible extends Omit<
  EntradaAuditoriaNormalizada,
  "tenantId" | "actorId"
> {
  tenantId: string;
  actorId: string;
}

export type HashVersion = 1 | typeof HASH_VERSION_ACTUAL;

export interface MetadatosHashAuditoria {
  id: string;
  createdAt: string;
  hashVersion: HashVersion;
}

interface ContextoNormalizacion {
  readonly ancestros: WeakSet<object>;
  nodos: number;
}

function errorJson(detalle: string): never {
  throw new TypeError(`datos no es JSON válido: ${detalle}`);
}

function comprobarLimites(
  contexto: ContextoNormalizacion,
  profundidad: number,
): void {
  if (profundidad > MAX_JSON_DEPTH) {
    errorJson(`supera ${MAX_JSON_DEPTH} niveles de profundidad`);
  }
  contexto.nodos += 1;
  if (contexto.nodos > MAX_JSON_NODES) {
    errorJson(`supera ${MAX_JSON_NODES} valores`);
  }
}

function normalizarArray(
  valor: unknown[],
  contexto: ContextoNormalizacion,
  profundidad: number,
): JsonValue[] {
  const simbolosEnumerables = Object.getOwnPropertySymbols(valor).some(
    (simbolo) => Object.getOwnPropertyDescriptor(valor, simbolo)?.enumerable,
  );
  if (simbolosEnumerables) {
    errorJson("un array JSON no puede contener claves Symbol");
  }

  const claves = Object.keys(valor);
  if (claves.length !== valor.length) {
    errorJson("los arrays no pueden ser dispersos ni tener propiedades extra");
  }
  for (let indice = 0; indice < valor.length; indice += 1) {
    if (claves[indice] !== String(indice)) {
      errorJson(
        "los arrays no pueden ser dispersos ni tener propiedades extra",
      );
    }
  }

  return claves.map((clave) => {
    const descriptor = Object.getOwnPropertyDescriptor(valor, clave);
    if (!descriptor || !("value" in descriptor)) {
      errorJson("un array JSON no puede contener getters o setters");
    }
    return normalizarJsonInterno(descriptor.value, contexto, profundidad + 1);
  });
}

function normalizarObjeto(
  valor: object,
  contexto: ContextoNormalizacion,
  profundidad: number,
): { [key: string]: JsonValue } {
  const prototipo = Object.getPrototypeOf(valor);
  if (prototipo !== Object.prototype && prototipo !== null) {
    errorJson("sólo se permiten objetos JSON simples");
  }

  const simbolosEnumerables = Object.getOwnPropertySymbols(valor).some(
    (simbolo) => Object.getOwnPropertyDescriptor(valor, simbolo)?.enumerable,
  );
  if (simbolosEnumerables) {
    errorJson("un objeto JSON no puede contener claves Symbol");
  }

  const salida: { [key: string]: JsonValue } = Object.create(null) as {
    [key: string]: JsonValue;
  };
  for (const clave of Object.keys(valor).sort()) {
    const descriptor = Object.getOwnPropertyDescriptor(valor, clave);
    if (!descriptor || !("value" in descriptor)) {
      errorJson("un objeto JSON no puede contener getters o setters");
    }
    salida[clave] = normalizarJsonInterno(
      descriptor.value,
      contexto,
      profundidad + 1,
    );
  }
  return salida;
}

function normalizarJsonInterno(
  valor: unknown,
  contexto: ContextoNormalizacion,
  profundidad: number,
): JsonValue {
  comprobarLimites(contexto, profundidad);

  if (valor === null) return null;
  if (typeof valor === "string" || typeof valor === "boolean") return valor;
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) {
      errorJson("los números deben ser finitos");
    }
    return Object.is(valor, -0) ? 0 : valor;
  }
  if (typeof valor !== "object") {
    errorJson(`tipo ${typeof valor} no permitido`);
  }

  if (contexto.ancestros.has(valor)) {
    errorJson("contiene una referencia circular");
  }
  contexto.ancestros.add(valor);
  try {
    return Array.isArray(valor)
      ? normalizarArray(valor, contexto, profundidad)
      : normalizarObjeto(valor, contexto, profundidad);
  } finally {
    contexto.ancestros.delete(valor);
  }
}

export function normalizarJson(valor: unknown): JsonValue {
  return normalizarJsonInterno(
    valor,
    { ancestros: new WeakSet<object>(), nodos: 0 },
    0,
  );
}

function textoNoVacio(
  valor: unknown,
  campo: string,
  largoMaximo?: number,
): string {
  if (typeof valor !== "string") {
    throw new TypeError(`${campo} debe ser un string`);
  }
  const limpio = valor.trim();
  if (!limpio) {
    throw new TypeError(`${campo} no puede estar vacío`);
  }
  if (largoMaximo !== undefined && limpio.length > largoMaximo) {
    throw new TypeError(`${campo} supera ${largoMaximo} caracteres`);
  }
  return limpio;
}

function identidadOpcional(
  valor: unknown,
  campo: "tenantId" | "actorId",
  aplicarLimites: boolean,
): string | null {
  return valor === undefined
    ? null
    : textoNoVacio(
        valor,
        campo,
        aplicarLimites ? MAX_IDENTIDAD_LENGTH : undefined,
      );
}

function normalizarEntradaAuditoriaInterna(
  entrada: EntradaAuditoria,
  aplicarLimites: boolean,
): EntradaAuditoriaNormalizada {
  const datos =
    entrada.datos === undefined ? null : normalizarJson(entrada.datos);
  if (
    aplicarLimites &&
    Buffer.byteLength(serializarCanonico(datos), "utf8") > MAX_JSON_BYTES
  ) {
    throw new TypeError(`datos supera ${MAX_JSON_BYTES} bytes canónicos`);
  }

  return {
    tenantId: identidadOpcional(entrada.tenantId, "tenantId", aplicarLimites),
    actorId: identidadOpcional(entrada.actorId, "actorId", aplicarLimites),
    accion: textoNoVacio(
      entrada.accion,
      "accion",
      aplicarLimites ? MAX_ACCION_LENGTH : undefined,
    ),
    recurso: textoNoVacio(
      entrada.recurso,
      "recurso",
      aplicarLimites ? MAX_RECURSO_LENGTH : undefined,
    ),
    datos,
  };
}

export function normalizarEntradaAuditoria(
  entrada: EntradaAuditoria,
): EntradaAuditoriaNormalizada {
  return normalizarEntradaAuditoriaInterna(entrada, true);
}

/**
 * Reproduce exactamente la admisión v1. Los límites de bytes/longitud se
 * añadieron en v2 y no pueden aplicarse retroactivamente al verificar historia.
 */
export function normalizarEntradaAuditoriaV1Legacy(
  entrada: EntradaAuditoria,
): EntradaAuditoriaNormalizada {
  return normalizarEntradaAuditoriaInterna(entrada, false);
}

export function normalizarEntradaPersistible(
  entrada: EntradaAuditoria & { tenantId: string; actorId: string },
): EntradaAuditoriaPersistible {
  const normalizada = normalizarEntradaAuditoria(entrada);
  if (normalizada.tenantId === null) {
    throw new TypeError("tenantId es obligatorio");
  }
  if (normalizada.actorId === null) {
    throw new TypeError("actorId es obligatorio");
  }
  return {
    ...normalizada,
    tenantId: normalizada.tenantId,
    actorId: normalizada.actorId,
  };
}

function serializarCanonico(valor: JsonValue): string {
  if (valor === null || typeof valor !== "object") {
    return JSON.stringify(valor);
  }
  if (Array.isArray(valor)) {
    return `[${valor.map(serializarCanonico).join(",")}]`;
  }
  return `{${Object.keys(valor)
    .sort()
    .map(
      (clave) =>
        `${JSON.stringify(clave)}:${serializarCanonico(valor[clave] as JsonValue)}`,
    )
    .join(",")}}`;
}

function validarPrevHash(prevHash: string | null): void {
  if (prevHash !== null && !/^[a-f0-9]{64}$/.test(prevHash)) {
    throw new TypeError("prevHash debe ser null o un SHA-256 hexadecimal");
  }
}

function hashCanonico(payload: JsonValue): string {
  return createHash("sha256").update(serializarCanonico(payload)).digest("hex");
}

export function calcularHashNormalizado(
  prevHash: string | null,
  entrada: EntradaAuditoriaNormalizada,
): string {
  validarPrevHash(prevHash);
  const payload: JsonValue = {
    version: 1,
    prevHash,
    tenantId: entrada.tenantId,
    actorId: entrada.actorId,
    accion: entrada.accion,
    recurso: entrada.recurso,
    datos: entrada.datos,
  };
  return hashCanonico(payload);
}

function validarMetadatosV2(metadatos: MetadatosHashAuditoria): void {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      metadatos.id,
    )
  ) {
    throw new TypeError("id de auditoría debe ser UUID");
  }
  const fecha = new Date(metadatos.createdAt);
  if (
    Number.isNaN(fecha.getTime()) ||
    fecha.toISOString() !== metadatos.createdAt
  ) {
    throw new TypeError("createdAt debe ser un timestamp ISO UTC canónico");
  }
}

export function calcularHashPersistidoNormalizado(
  prevHash: string | null,
  entrada: EntradaAuditoriaNormalizada,
  metadatos: MetadatosHashAuditoria,
): string {
  validarPrevHash(prevHash);

  if (metadatos.hashVersion === 1) {
    return calcularHashNormalizado(prevHash, entrada);
  }
  if (metadatos.hashVersion !== HASH_VERSION_ACTUAL) {
    throw new TypeError(
      `versión de hash de auditoría no soportada: ${String(metadatos.hashVersion)}`,
    );
  }

  validarMetadatosV2(metadatos);
  return hashCanonico({
    version: metadatos.hashVersion,
    id: metadatos.id.toLowerCase(),
    createdAt: metadatos.createdAt,
    prevHash,
    tenantId: entrada.tenantId,
    actorId: entrada.actorId,
    accion: entrada.accion,
    recurso: entrada.recurso,
    datos: entrada.datos,
  });
}
