import { createHash } from "node:crypto";

const HASH_PAYLOAD_VERSION = 1;
const MAX_JSON_DEPTH = 64;
const MAX_JSON_NODES = 10_000;

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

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

export interface EntradaAuditoriaPersistible
  extends Omit<EntradaAuditoriaNormalizada, "tenantId" | "actorId"> {
  tenantId: string;
  actorId: string;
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
  const claves = Object.keys(valor);
  if (claves.length !== valor.length) {
    errorJson("los arrays no pueden ser dispersos ni tener propiedades extra");
  }
  for (let indice = 0; indice < valor.length; indice += 1) {
    if (claves[indice] !== String(indice)) {
      errorJson("los arrays no pueden ser dispersos ni tener propiedades extra");
    }
  }

  return valor.map((elemento) =>
    normalizarJsonInterno(elemento, contexto, profundidad + 1),
  );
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

function textoNoVacio(valor: unknown, campo: string): string {
  if (typeof valor !== "string") {
    throw new TypeError(`${campo} debe ser un string`);
  }
  const limpio = valor.trim();
  if (!limpio) {
    throw new TypeError(`${campo} no puede estar vacío`);
  }
  return limpio;
}

function identidadOpcional(
  valor: unknown,
  campo: "tenantId" | "actorId",
): string | null {
  return valor === undefined ? null : textoNoVacio(valor, campo);
}

export function normalizarEntradaAuditoria(
  entrada: EntradaAuditoria,
): EntradaAuditoriaNormalizada {
  return {
    tenantId: identidadOpcional(entrada.tenantId, "tenantId"),
    actorId: identidadOpcional(entrada.actorId, "actorId"),
    accion: textoNoVacio(entrada.accion, "accion"),
    recurso: textoNoVacio(entrada.recurso, "recurso"),
    datos:
      entrada.datos === undefined ? null : normalizarJson(entrada.datos),
  };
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

export function calcularHashNormalizado(
  prevHash: string | null,
  entrada: EntradaAuditoriaNormalizada,
): string {
  validarPrevHash(prevHash);
  const payload: JsonValue = {
    version: HASH_PAYLOAD_VERSION,
    prevHash,
    tenantId: entrada.tenantId,
    actorId: entrada.actorId,
    accion: entrada.accion,
    recurso: entrada.recurso,
    datos: entrada.datos,
  };
  return createHash("sha256")
    .update(serializarCanonico(payload))
    .digest("hex");
}
