import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  // Apunta a los archivos de tabla concretos, no al directorio: "./src/schema"
  // incluiría también src/schema/index.ts (barrel de re-exports), duplicando
  // cada tabla. Task 4+ debe añadir sus archivos de schema a este array.
  schema: [
    "./src/schema/auth.ts",
    "./src/schema/departamento.ts",
    "./src/schema/auditoria.ts",
    "./src/schema/custodia-catalogos.ts",
    "./src/schema/custodia.ts",
    "./src/schema/custodia-satelites.ts",
    "./src/schema/remate.ts",
  ],
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://alertas:alertas_dev@localhost:5432/alertas" },
});
