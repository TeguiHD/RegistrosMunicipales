import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { hashPassword, verifyPassword } from "@plataforma/crypto";
import { createDbClient } from "@plataforma/db";
import * as schema from "@plataforma/db/schema";
import { ac, roles } from "./permissions.js";

const url = process.env.DATABASE_URL ?? "postgres://alertas:alertas_dev@localhost:5432/alertas";
const { db } = createDbClient(url);

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET ?? "dev-secret-solo-local",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3001",
  // El adapter necesita el schema explícito: `createDbClient` construye el
  // cliente drizzle sin schema (`drizzle({ client: sql })`), por lo que
  // `db._.fullSchema` queda vacío y el adapter no puede resolver las tablas
  // sin este argumento (verificado en tiempo de ejecución: sin `schema` aquí,
  // `auth.api.signUpEmail` lanza "Drizzle adapter failed to initialize.
  // Schema not found.").
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, password: { hash: hashPassword, verify: verifyPassword } },
  plugins: [
    organization({
      ac,
      roles,
      schema: { organization: { additionalFields: { comuna: { type: "string" }, region: { type: "string" } } } },
    }),
  ],
});

export type Auth = typeof auth;
