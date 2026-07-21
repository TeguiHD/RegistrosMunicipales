import {
  calcularHashNormalizado,
  calcularHashPersistidoNormalizado,
  normalizarEntradaAuditoria,
  normalizarEntradaAuditoriaV1Legacy,
} from "./auditoria-hash.js";

const SHA256_HEX = /^[a-f0-9]{64}$/;
const GENESIS = "GENESIS";

export interface FilaAuditoriaPersistida {
  id: string;
  tenantId: string;
  actorId: string | null;
  accion: string;
  recurso: string;
  datos: unknown;
  prevHash: string | null;
  hash: string;
  hashVersion: number;
  createdAt: string;
  createdAtIsCanonical: boolean;
}

export interface CabezaAuditoriaPersistida {
  tenantId: string;
  headHash: string;
}

export interface ResumenCadenaAuditoria {
  eventos: number;
  tenants: number;
  version1: number;
  version2: number;
}

function textoCanonico(
  valor: unknown,
  campo: string,
  referencia: string,
): string {
  if (typeof valor !== "string" || !valor) {
    throw new Error(`${referencia}: ${campo} debe ser un string no vacío`);
  }
  if (valor !== valor.trim()) {
    throw new Error(`${referencia}: ${campo} no está en forma canónica`);
  }
  return valor;
}

function hashCanonico(
  valor: unknown,
  campo: string,
  referencia: string,
): string {
  if (typeof valor !== "string" || !SHA256_HEX.test(valor)) {
    throw new Error(`${referencia}: ${campo} no es SHA-256 canónico`);
  }
  return valor;
}

function verificarTenant(
  tenantId: string,
  filas: FilaAuditoriaPersistida[],
): { headHash: string; version1: number; version2: number } {
  const porPrev = new Map<string, FilaAuditoriaPersistida>();
  const hashes = new Set<string>();

  for (const fila of filas) {
    if (hashes.has(fila.hash)) {
      throw new Error(`tenant ${tenantId}: hash duplicado ${fila.hash}`);
    }
    hashes.add(fila.hash);
    const clave = fila.prevHash ?? GENESIS;
    if (porPrev.has(clave)) {
      throw new Error(`tenant ${tenantId}: bifurcación en prev_hash ${clave}`);
    }
    porPrev.set(clave, fila);
  }

  let fila = porPrev.get(GENESIS);
  if (!fila) {
    throw new Error(
      `tenant ${tenantId}: cadena desconectada o cíclica; falta génesis`,
    );
  }

  let prevHash: string | null = null;
  let version1 = 0;
  let version2 = 0;
  let alcanzoV2 = false;
  const visitados = new Set<string>();

  while (fila) {
    const referencia = `evento ${fila.id}`;
    if (visitados.has(fila.hash)) {
      throw new Error(`tenant ${tenantId}: cadena cíclica`);
    }
    visitados.add(fila.hash);

    const entradaBase = {
      tenantId: fila.tenantId,
      actorId: fila.actorId ?? undefined,
      accion: fila.accion,
      recurso: fila.recurso,
      datos: fila.datos,
    };
    let esperado: string;
    if (fila.hashVersion === 1) {
      if (alcanzoV2) {
        throw new Error(`tenant ${tenantId}: evento v1 posterior a v2`);
      }
      version1 += 1;
      esperado = calcularHashNormalizado(
        prevHash,
        normalizarEntradaAuditoriaV1Legacy(entradaBase),
      );
    } else if (fila.hashVersion === 2) {
      alcanzoV2 = true;
      version2 += 1;
      if (fila.actorId === null) {
        throw new Error(`${referencia}: actor_id es obligatorio en v2`);
      }
      if (!fila.createdAtIsCanonical) {
        throw new Error(
          `${referencia}: created_at debe tener precisión de milisegundos`,
        );
      }
      esperado = calcularHashPersistidoNormalizado(
        prevHash,
        normalizarEntradaAuditoria(entradaBase),
        {
          id: fila.id,
          createdAt: fila.createdAt,
          hashVersion: 2,
        },
      );
    } else {
      throw new Error(
        `${referencia}: hash_version no soportada ${String(fila.hashVersion)}`,
      );
    }

    if (esperado !== fila.hash) {
      throw new Error(
        `tenant ${tenantId}: hash v${fila.hashVersion} inválido en ${fila.id}`,
      );
    }
    prevHash = fila.hash;
    fila = porPrev.get(fila.hash);
  }

  if (visitados.size !== filas.length || prevHash === null) {
    throw new Error(`tenant ${tenantId}: cadena desconectada o cíclica`);
  }
  return { headHash: prevHash, version1, version2 };
}

export function verificarCadenaAuditoria(
  filasEntrada: FilaAuditoriaPersistida[],
  cabezasEntrada: CabezaAuditoriaPersistida[],
): ResumenCadenaAuditoria {
  const ids = new Set<string>();
  const porTenant = new Map<string, FilaAuditoriaPersistida[]>();

  for (const filaEntrada of filasEntrada) {
    const id = textoCanonico(filaEntrada.id, "id", "evento");
    if (ids.has(id)) throw new Error(`id de auditoría duplicado: ${id}`);
    ids.add(id);
    const referencia = `evento ${id}`;
    const tenantId = textoCanonico(
      filaEntrada.tenantId,
      "tenant_id",
      referencia,
    );
    const actorId =
      filaEntrada.actorId === null
        ? null
        : textoCanonico(filaEntrada.actorId, "actor_id", referencia);
    const fila = {
      ...filaEntrada,
      id,
      tenantId,
      actorId,
      accion: textoCanonico(filaEntrada.accion, "accion", referencia),
      recurso: textoCanonico(filaEntrada.recurso, "recurso", referencia),
      hash: hashCanonico(filaEntrada.hash, "hash", referencia),
      prevHash:
        filaEntrada.prevHash === null
          ? null
          : hashCanonico(filaEntrada.prevHash, "prev_hash", referencia),
    };
    const grupo = porTenant.get(tenantId) ?? [];
    grupo.push(fila);
    porTenant.set(tenantId, grupo);
  }

  const cabezas = new Map<string, string>();
  for (const cabeza of cabezasEntrada) {
    const tenantId = textoCanonico(cabeza.tenantId, "tenant_id", "cabeza");
    if (cabezas.has(tenantId)) {
      throw new Error(`cabeza duplicada para tenant ${tenantId}`);
    }
    cabezas.set(
      tenantId,
      hashCanonico(cabeza.headHash, "head_hash", `tenant ${tenantId}`),
    );
  }

  let version1 = 0;
  let version2 = 0;
  for (const [tenantId, filas] of porTenant) {
    const resultado = verificarTenant(tenantId, filas);
    if (cabezas.get(tenantId) !== resultado.headHash) {
      throw new Error(`tenant ${tenantId}: cabeza persistida no coincide`);
    }
    cabezas.delete(tenantId);
    version1 += resultado.version1;
    version2 += resultado.version2;
  }
  if (cabezas.size > 0) {
    throw new Error(
      `cabeza sin cadena para tenant ${cabezas.keys().next().value}`,
    );
  }

  return {
    eventos: filasEntrada.length,
    tenants: porTenant.size,
    version1,
    version2,
  };
}
