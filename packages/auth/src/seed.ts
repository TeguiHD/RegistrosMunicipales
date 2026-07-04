import { APIError } from "better-auth";
import { createDbClient } from "@plataforma/db";
import { auth } from "./auth.js";

// Fallback SOLO fuera de producción: mismo patrón que `envODevFallback` en
// auth.ts (no se reexporta desde ahí porque no forma parte de la API pública
// del módulo — se replica localmente para no acoplar ambos archivos).
function envODevFallback(nombre: string, valorDev: string): string {
  const valor = process.env[nombre];
  if (valor) return valor;
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${nombre} es obligatoria en producción`);
  }
  return valorDev;
}

const ADMIN_EMAIL = "admin@iquique.cl";
const ADMIN_PASS = envODevFallback("SEED_ADMIN_PASSWORD", "Iquique-Admin-2026!");

export async function seed(): Promise<{ tenantId: string; adminEmail: string }> {
  const url = process.env.DATABASE_URL ?? "postgres://alertas:alertas_dev@localhost:5432/alertas";
  const { sql } = createDbClient(url);
  try {
    // Usuario admin (idempotente): si ya existe, better-auth responde con un
    // APIError 422 / code USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL (verificado
    // contra better-auth@1.6.23, ver api/routes/sign-up.mjs) — se ignora ESE
    // error puntual; cualquier otro (p.ej. password inválida, BD caída) se
    // relanza para no esconder fallas reales bajo el disfraz de "ya existía".
    await auth.api.signUpEmail({ body: { email: ADMIN_EMAIL, password: ADMIN_PASS, name: "Admin Iquique" } }).catch(
      (error: unknown) => {
        const esUsuarioExistente =
          error instanceof APIError && error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL";
        if (!esUsuarioExistente) throw error;
        return undefined;
      },
    );
    const userRows = await sql`SELECT id FROM "user" WHERE email = ${ADMIN_EMAIL} LIMIT 1`;
    const userId = userRows[0]?.id as string;

    // Organización Iquique (idempotente por slug).
    const existing = await sql`SELECT id FROM organization WHERE slug = 'iquique' LIMIT 1`;
    let tenantId = existing[0]?.id as string | undefined;
    if (!tenantId) {
      const created = await sql`
        INSERT INTO organization (id, name, slug, comuna, region, created_at)
        VALUES (gen_random_uuid()::text, 'Municipalidad de Iquique', 'iquique', 'Iquique', 'Tarapacá', now())
        RETURNING id`;
      tenantId = created[0]?.id as string;
    }

    // Membresía admin_municipal (idempotente).
    await sql`
      INSERT INTO member (id, organization_id, user_id, role, created_at)
      SELECT gen_random_uuid()::text, ${tenantId}, ${userId}, 'admin_municipal', now()
      WHERE NOT EXISTS (SELECT 1 FROM member WHERE organization_id = ${tenantId} AND user_id = ${userId})`;

    return { tenantId: tenantId!, adminEmail: ADMIN_EMAIL };
  } finally {
    await sql.end();
  }
}
