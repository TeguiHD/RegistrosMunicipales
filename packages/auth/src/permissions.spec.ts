import { describe, expect, it } from "vitest";
import { roles, statements } from "./permissions.js";

const ACCIONES_CUSTODIA = [
  "crear",
  "leer",
  "actualizar",
  "cambiar_estado",
  "registrar_pago",
  "registrar_entrega",
  "gestionar_catalogo",
] as const;

type AccionCustodia = (typeof ACCIONES_CUSTODIA)[number];
type RolNombre = keyof typeof roles;

const MATRIZ_CUSTODIA = {
  super_admin: ACCIONES_CUSTODIA,
  admin_municipal: ["leer", "gestionar_catalogo"],
  dpo: ["leer"],
  supervisor: ACCIONES_CUSTODIA,
  operador: ["leer", "cambiar_estado"],
  digitador: ["crear", "leer", "actualizar"],
  jefe_departamento: ["leer"],
  funcionario_terreno: ["crear", "leer", "cambiar_estado"],
  consulta: ["leer"],
  integracion: ["crear", "leer"],
} as const satisfies Record<RolNombre, readonly AccionCustodia[]>;

describe("permisos de custodia", () => {
  it("declara exactamente las acciones canónicas", () => {
    expect(statements.custodia).toEqual(ACCIONES_CUSTODIA);
  });

  for (const rolNombre of Object.keys(MATRIZ_CUSTODIA) as RolNombre[]) {
    it(`${rolNombre} autoriza exactamente su matriz de custodia`, () => {
      const permitidas = MATRIZ_CUSTODIA[rolNombre] as readonly AccionCustodia[];

      for (const accion of ACCIONES_CUSTODIA) {
        expect(roles[rolNombre].authorize({ custodia: [accion] }).success).toBe(
          permitidas.includes(accion),
        );
      }
    });
  }

  it("deniega acciones y recursos desconocidos", () => {
    expect(
      roles.super_admin.authorize({
        custodia: ["accion_inventada"],
      } as never).success,
    ).toBe(false);
    expect(
      roles.super_admin.authorize({
        recurso_inventado: ["leer"],
      } as never).success,
    ).toBe(false);
  });
});
