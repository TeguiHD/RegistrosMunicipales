import { createAccessControl } from "better-auth/plugins/access";

// Recursos del dominio y acciones permitidas (se amplía en SP-2+).
export const statements = {
  alerta: ["crear", "leer", "actualizar", "asignar", "cerrar", "derivar"],
  usuario: ["crear", "leer", "actualizar", "desactivar"],
  catalogo: ["leer", "gestionar"],
  cumplimiento: ["leer", "gestionar_arco", "gestionar_brecha"],
  auditoria: ["leer"],
} as const;

export const ac = createAccessControl(statements);

export const roles = {
  super_admin: ac.newRole({
    alerta: ["crear", "leer", "actualizar", "asignar", "cerrar", "derivar"],
    usuario: ["crear", "leer", "actualizar", "desactivar"],
    catalogo: ["leer", "gestionar"], cumplimiento: ["leer", "gestionar_arco", "gestionar_brecha"], auditoria: ["leer"],
  }),
  admin_municipal: ac.newRole({
    alerta: ["crear", "leer", "actualizar", "asignar", "cerrar", "derivar"],
    usuario: ["crear", "leer", "actualizar", "desactivar"], catalogo: ["leer", "gestionar"], auditoria: ["leer"],
  }),
  dpo: ac.newRole({ cumplimiento: ["leer", "gestionar_arco", "gestionar_brecha"], auditoria: ["leer"], alerta: ["leer"] }),
  supervisor: ac.newRole({ alerta: ["leer", "actualizar", "asignar", "cerrar", "derivar"], catalogo: ["leer"] }),
  operador: ac.newRole({ alerta: ["leer", "actualizar", "asignar"], catalogo: ["leer"] }),
  digitador: ac.newRole({ alerta: ["crear", "leer", "actualizar"], catalogo: ["leer"] }),
  jefe_departamento: ac.newRole({ alerta: ["leer", "actualizar", "asignar"], catalogo: ["leer"] }),
  funcionario_terreno: ac.newRole({ alerta: ["leer", "actualizar"] }),
  consulta: ac.newRole({ alerta: ["leer"], catalogo: ["leer"] }),
  integracion: ac.newRole({ alerta: ["crear"] }),
} as const;
