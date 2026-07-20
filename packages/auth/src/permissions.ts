import { createAccessControl } from "better-auth/plugins/access";

// Recursos del dominio y acciones permitidas (se amplía en SP-2+).
export const statements = {
  alerta: ["crear", "leer", "actualizar", "asignar", "cerrar", "derivar"],
  usuario: ["crear", "leer", "actualizar", "desactivar"],
  catalogo: ["leer", "gestionar"],
  cumplimiento: ["leer", "gestionar_arco", "gestionar_brecha"],
  auditoria: ["leer"],
  custodia: [
    "crear",
    "leer",
    "actualizar",
    "cambiar_estado",
    "registrar_pago",
    "registrar_entrega",
    "gestionar_catalogo",
  ],
} as const;

export const ac = createAccessControl(statements);

export const roles = {
  super_admin: ac.newRole({
    alerta: ["crear", "leer", "actualizar", "asignar", "cerrar", "derivar"],
    usuario: ["crear", "leer", "actualizar", "desactivar"],
    catalogo: ["leer", "gestionar"],
    cumplimiento: ["leer", "gestionar_arco", "gestionar_brecha"],
    auditoria: ["leer"],
    custodia: [
      "crear",
      "leer",
      "actualizar",
      "cambiar_estado",
      "registrar_pago",
      "registrar_entrega",
      "gestionar_catalogo",
    ],
  }),
  admin_municipal: ac.newRole({
    alerta: ["crear", "leer", "actualizar", "asignar", "cerrar", "derivar"],
    usuario: ["crear", "leer", "actualizar", "desactivar"],
    catalogo: ["leer", "gestionar"],
    auditoria: ["leer"],
    custodia: [
      "crear",
      "leer",
      "actualizar",
      "cambiar_estado",
      "registrar_pago",
      "registrar_entrega",
      "gestionar_catalogo",
    ],
  }),
  dpo: ac.newRole({
    cumplimiento: ["leer", "gestionar_arco", "gestionar_brecha"],
    auditoria: ["leer"],
    alerta: ["leer"],
    custodia: ["leer"],
  }),
  supervisor: ac.newRole({
    alerta: ["leer", "actualizar", "asignar", "cerrar", "derivar"],
    catalogo: ["leer"],
    custodia: [
      "crear",
      "leer",
      "actualizar",
      "cambiar_estado",
      "registrar_pago",
      "registrar_entrega",
      "gestionar_catalogo",
    ],
  }),
  operador: ac.newRole({
    alerta: ["leer", "actualizar", "asignar"],
    catalogo: ["leer"],
    custodia: ["leer", "cambiar_estado"],
  }),
  digitador: ac.newRole({
    alerta: ["crear", "leer", "actualizar"],
    catalogo: ["leer"],
    custodia: ["crear", "leer", "actualizar"],
  }),
  jefe_departamento: ac.newRole({
    alerta: ["leer", "actualizar", "asignar"],
    catalogo: ["leer"],
    custodia: ["leer"],
  }),
  funcionario_terreno: ac.newRole({
    alerta: ["leer", "actualizar"],
    custodia: ["crear", "leer", "cambiar_estado"],
  }),
  consulta: ac.newRole({
    alerta: ["leer"],
    catalogo: ["leer"],
    custodia: ["leer"],
  }),
  integracion: ac.newRole({
    alerta: ["crear"],
    custodia: ["crear", "leer"],
  }),
} as const;
