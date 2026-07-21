import {
  calcularHashNormalizado,
  normalizarEntradaAuditoriaV1Legacy,
} from "./auditoria-hash.js";
import { assertRuntimePostgresConnectionUrl } from "@plataforma/db";

const SHA256_HEX = /^[a-f0-9]{64}$/;
const GENESIS = "GENESIS";

export interface FilaAuditoriaV1 {
  id: string;
  tenantId: string;
  actorId: string | null;
  accion: string;
  recurso: string;
  datos: unknown;
  prevHash: string | null;
  hash: string;
}

export interface IdentidadRolMantenimiento {
  rolsuper: boolean;
  rolbypassrls: boolean;
}

export interface ResumenVerificacionV1 {
  eventos: number;
  tenants: number;
}

interface DatabaseTarget {
  database: string;
  host: string;
  port: string;
}

type FilaAuditoriaV1Validada = FilaAuditoriaV1;

function textoCanonico(
  valor: unknown,
  campo: string,
  referencia: string,
): string {
  if (typeof valor !== "string" || valor.length === 0) {
    throw new Error(`${referencia}: ${campo} debe ser un string no vacío`);
  }
  if (valor !== valor.trim()) {
    throw new Error(
      `${referencia}: ${campo} no está almacenado en forma canónica`,
    );
  }
  return valor;
}

function hashCanonico(
  valor: unknown,
  campo: "hash" | "prev_hash",
  referencia: string,
): string {
  if (typeof valor !== "string" || !SHA256_HEX.test(valor)) {
    throw new Error(
      `${referencia}: ${campo} debe ser un SHA-256 hexadecimal canónico`,
    );
  }
  return valor;
}

function validarFila(
  fila: FilaAuditoriaV1,
  indice: number,
): FilaAuditoriaV1Validada {
  const referencia = `evento v1 en posición ${indice}`;
  const id = textoCanonico(fila.id, "id", referencia);
  const evento = `evento v1 ${id}`;
  const tenantId = textoCanonico(fila.tenantId, "tenant_id", evento);
  const actorId =
    fila.actorId === null
      ? null
      : textoCanonico(fila.actorId, "actor_id", evento);
  const accion = textoCanonico(fila.accion, "accion", evento);
  const recurso = textoCanonico(fila.recurso, "recurso", evento);
  const hash = hashCanonico(fila.hash, "hash", evento);
  const prevHash =
    fila.prevHash === null
      ? null
      : hashCanonico(fila.prevHash, "prev_hash", evento);

  return {
    ...fila,
    id,
    tenantId,
    actorId,
    accion,
    recurso,
    prevHash,
    hash,
  };
}

function clavePrev(prevHash: string | null): string {
  return prevHash ?? GENESIS;
}

function verificarTenant(
  tenantId: string,
  filas: FilaAuditoriaV1Validada[],
): void {
  const porPrev = new Map<string, FilaAuditoriaV1Validada>();
  const hashes = new Set<string>();

  for (const fila of filas) {
    if (hashes.has(fila.hash)) {
      throw new Error(
        `tenant ${tenantId}: hash duplicado en la cadena v1 (${fila.hash})`,
      );
    }
    hashes.add(fila.hash);

    const clave = clavePrev(fila.prevHash);
    if (porPrev.has(clave)) {
      throw new Error(
        `tenant ${tenantId}: bifurcación; más de un evento usa prev_hash ${clave}`,
      );
    }
    porPrev.set(clave, fila);
  }

  let fila = porPrev.get(GENESIS);
  if (!fila) {
    throw new Error(
      `tenant ${tenantId}: cadena v1 desconectada o cíclica; falta génesis`,
    );
  }

  const visitados = new Set<string>();
  let prevHash: string | null = null;
  while (fila) {
    if (visitados.has(fila.hash)) {
      throw new Error(`tenant ${tenantId}: cadena v1 cíclica`);
    }
    visitados.add(fila.hash);

    const entrada = normalizarEntradaAuditoriaV1Legacy({
      tenantId: fila.tenantId,
      actorId: fila.actorId ?? undefined,
      accion: fila.accion,
      recurso: fila.recurso,
      datos: fila.datos,
    });
    const esperado = calcularHashNormalizado(prevHash, entrada);
    if (esperado !== fila.hash) {
      throw new Error(
        `tenant ${tenantId}: hash v1 inválido en evento ${fila.id}`,
      );
    }

    prevHash = fila.hash;
    fila = porPrev.get(fila.hash);
  }

  if (visitados.size !== filas.length) {
    throw new Error(`tenant ${tenantId}: cadena v1 desconectada o cíclica`);
  }
}

export function verificarCadenaV1(
  filas: FilaAuditoriaV1[],
): ResumenVerificacionV1 {
  const filasValidadas = filas.map(validarFila);
  const porTenant = new Map<string, FilaAuditoriaV1Validada[]>();
  const ids = new Set<string>();

  for (const fila of filasValidadas) {
    if (ids.has(fila.id)) {
      throw new Error(`id de evento v1 duplicado: ${fila.id}`);
    }
    ids.add(fila.id);

    const grupo = porTenant.get(fila.tenantId) ?? [];
    grupo.push(fila);
    porTenant.set(fila.tenantId, grupo);
  }

  for (const [tenantId, grupo] of porTenant) {
    verificarTenant(tenantId, grupo);
  }

  return { eventos: filas.length, tenants: porTenant.size };
}

export function afirmarRolMantenimiento(
  identidad: IdentidadRolMantenimiento | undefined,
): asserts identidad is IdentidadRolMantenimiento {
  if (
    !identidad ||
    (identidad.rolsuper !== true && identidad.rolbypassrls !== true)
  ) {
    throw new Error(
      "la verificación de auditoría exige un rol de mantenimiento con rolsuper o rolbypassrls",
    );
  }
}

function parseDatabaseTarget(value: string, name: string): DatabaseTarget {
  const url = assertRuntimePostgresConnectionUrl(value, name);
  const database = url.pathname.slice(1);
  return {
    database,
    host: url.hostname.toLowerCase().replace(/^\[|\]$/g, ""),
    port: url.port || "5432",
  };
}

export function afirmarMismoDestinoDatabase(
  maintenanceUrl: string,
  ownerUrl: string,
): DatabaseTarget {
  const mantenimiento = parseDatabaseTarget(
    maintenanceUrl,
    "AUDIT_MAINTENANCE_DATABASE_URL",
  );
  const owner = parseDatabaseTarget(ownerUrl, "DATABASE_URL");
  if (
    mantenimiento.database !== owner.database ||
    mantenimiento.host !== owner.host ||
    mantenimiento.port !== owner.port
  ) {
    throw new Error(
      "AUDIT_MAINTENANCE_DATABASE_URL y DATABASE_URL deben apuntar a la misma instancia/base",
    );
  }
  return mantenimiento;
}

export function afirmarVerificacionNoVacia(
  total: number,
  permitirVacia: boolean,
): void {
  if (total === 0 && !permitirVacia) {
    throw new Error(
      "la bitácora v1 está vacía; usar ALLOW_EMPTY_AUDIT_VERIFICATION=true sólo tras confirmarlo explícitamente",
    );
  }
}
