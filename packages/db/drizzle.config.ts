import { defineConfig } from "drizzle-kit";
import { resolveMigrationDatabaseUrl } from "./src/migration-database-url.js";

const databaseUrl = resolveMigrationDatabaseUrl();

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
  dbCredentials: { url: databaseUrl },
});
