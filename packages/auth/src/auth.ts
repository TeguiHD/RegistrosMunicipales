import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { hashPassword, verifyPassword } from "@plataforma/crypto";
import { createDbClient } from "@plataforma/db";
import * as schema from "@plataforma/db/schema";
import { ac, roles } from "./permissions.js";
import { assertSecureAuthUrl, envODevFallback } from "./env.js";

const url = envODevFallback(
  "DATABASE_URL",
  "postgres://alertas:alertas_dev@localhost:5432/alertas",
);
const { db, sql } = createDbClient(url);
let cierreDatabase: Promise<void> | undefined;
const baseURL = assertSecureAuthUrl(
  "BETTER_AUTH_URL",
  envODevFallback("BETTER_AUTH_URL", "http://localhost:3001"),
);

export const auth = betterAuth({
  // better-auth's `validateSecret` ya revienta en prod si falta/usa el default,
  // pero un fallback incondicional aquí desactivaba ese guard; con `envODevFallback`
  // la ausencia en producción revienta ANTES de llegar a `betterAuth(...)`.
  secret: envODevFallback("BETTER_AUTH_SECRET", "dev-secret-solo-local"),
  // El fallback http:// también deshabilita cookies `Secure` si se usara en prod.
  baseURL,
  // El adapter necesita el schema explícito: `createDbClient` construye el
  // cliente drizzle sin schema (`drizzle({ client: sql })`), por lo que
  // `db._.fullSchema` queda vacío y el adapter no puede resolver las tablas
  // sin este argumento (verificado en tiempo de ejecución: sin `schema` aquí,
  // `auth.api.signUpEmail` lanza "Drizzle adapter failed to initialize.
  // Schema not found.").
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    password: { hash: hashPassword, verify: verifyPassword },
  },
  plugins: [
    organization({
      ac,
      roles,
      schema: {
        organization: {
          additionalFields: {
            comuna: { type: "string" },
            region: { type: "string" },
          },
        },
      },
      // Los tenants municipales se provisionan por seed/ops, jamás self-service; el default del plugin es `true`.
      allowUserToCreateOrganization: false,
    }),
  ],
});

export type Auth = typeof auth;

export function closeAuthDatabase(): Promise<void> {
  cierreDatabase ??= sql.end();
  return cierreDatabase;
}
