import { APIError } from "better-auth";
import { createDbClient } from "@plataforma/db";
import { auth } from "./auth.js";
import { envODevFallback } from "./env.js";

const ADMIN_EMAIL = "admin@iquique.cl";
const ADMIN_PASS = envODevFallback(
  "SEED_ADMIN_PASSWORD",
  "Iquique-Admin-2026!",
);

interface TenantAdminSeed {
  adminEmail: string;
  adminPassword: string;
  comuna: string;
  name: string;
  region: string;
  slug: string;
}

function incluyeAdminMunicipal(role: unknown): boolean {
  return (
    typeof role === "string" &&
    role
      .split(",")
      .map((item) => item.trim())
      .includes("admin_municipal")
  );
}

export async function provisionTenantAdmin(
  config: TenantAdminSeed,
): Promise<{ tenantId: string; adminEmail: string }> {
  const url = envODevFallback(
    "DATABASE_URL",
    "postgres://alertas:alertas_dev@localhost:5432/alertas",
  );
  const { sql } = createDbClient(url);
  let nuevoUsuarioId: string | undefined;
  try {
    try {
      return await sql.begin(async (tx) => {
        // Better Auth persiste el usuario por otro pool. READ COMMITTED es
        // obligatorio para que las lecturas posteriores vean ese commit aunque
        // el servidor tenga un aislamiento por defecto más estricto.
        await tx`SET TRANSACTION ISOLATION LEVEL READ COMMITTED`;
        await tx`
          SELECT pg_advisory_xact_lock(
            hashtextextended(${"seed:tenant-admin:" + config.slug}, 0::bigint)
          )
        `;

        const users = await tx`
          SELECT id
          FROM "user"
          WHERE email = ${config.adminEmail}
          LIMIT 1
        `;
        const organizations = await tx`
          SELECT id
          FROM organization
          WHERE slug = ${config.slug}
          LIMIT 1
        `;
        const existingUserId = users[0]?.["id"];
        const existingTenantId = organizations[0]?.["id"];

        if (
          typeof existingUserId === "string" ||
          typeof existingTenantId === "string"
        ) {
          if (
            typeof existingUserId !== "string" ||
            typeof existingTenantId !== "string"
          ) {
            throw new Error(
              `seed abortado: el correo o tenant preexistía sin el aprovisionamiento admin completo`,
            );
          }
          const memberships = await tx`
            SELECT role
            FROM member
            WHERE organization_id = ${existingTenantId}
              AND user_id = ${existingUserId}
            LIMIT 1
          `;
          if (!incluyeAdminMunicipal(memberships[0]?.["role"])) {
            throw new Error(
              `seed abortado: ${config.adminEmail} preexistía sin la membresía admin esperada`,
            );
          }
          return {
            tenantId: existingTenantId,
            adminEmail: config.adminEmail,
          };
        }

        let registeredUserId: string;
        try {
          const registration = await auth.api.signUpEmail({
            body: {
              email: config.adminEmail,
              password: config.adminPassword,
              name: `Admin ${config.name}`,
            },
          });
          registeredUserId = registration.user.id;
          if (!registeredUserId) {
            throw new Error(
              `Better Auth no devolvió el id de ${config.adminEmail}`,
            );
          }
          nuevoUsuarioId = registeredUserId;
        } catch (error: unknown) {
          const emailReclamado =
            error instanceof APIError &&
            error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL";
          if (emailReclamado) {
            throw new Error(
              `seed abortado: ${config.adminEmail} fue reclamado durante el aprovisionamiento`,
            );
          }
          throw error;
        }

        const userRows = await tx`
          SELECT id
          FROM "user"
          WHERE email = ${config.adminEmail}
          LIMIT 1
        `;
        const userId = userRows[0]?.["id"];
        if (typeof userId !== "string") {
          throw new Error(`Better Auth no persistió ${config.adminEmail}`);
        }
        // Si la respuesta fue incoherente, compensar la identidad realmente
        // persistida, no un id posiblemente adulterado.
        nuevoUsuarioId = userId;
        if (userId !== registeredUserId) {
          throw new Error(
            `seed abortado: la identidad confirmada para ${config.adminEmail} no coincide con la persistida`,
          );
        }

        const tenantRows = await tx`
          INSERT INTO organization (
            id, name, slug, comuna, region, created_at
          )
          VALUES (
            gen_random_uuid()::text,
            ${config.name},
            ${config.slug},
            ${config.comuna},
            ${config.region},
            now()
          )
          RETURNING id
        `;
        const tenantId = tenantRows[0]?.["id"];
        if (typeof tenantId !== "string") {
          throw new Error(`No se pudo aprovisionar el tenant ${config.slug}`);
        }

        await tx`
          INSERT INTO member (
            id, organization_id, user_id, role, created_at
          )
          VALUES (
            gen_random_uuid()::text,
            ${tenantId},
            ${userId},
            'admin_municipal',
            now()
          )
          ON CONFLICT (organization_id, user_id) DO NOTHING
        `;

        const provisioned = await tx`
          SELECT role
          FROM member
          WHERE organization_id = ${tenantId}
            AND user_id = ${userId}
          LIMIT 1
        `;
        const finalRole = provisioned[0]?.["role"];
        if (!incluyeAdminMunicipal(finalRole)) {
          throw new Error(
            `El seed no confirmó admin_municipal para ${config.adminEmail}`,
          );
        }

        return { tenantId, adminEmail: config.adminEmail };
      });
    } catch (error: unknown) {
      if (nuevoUsuarioId) {
        try {
          // Better Auth escribió por otro pool y no participa del rollback
          // anterior. Borrar sólo el id/email recién confirmado y únicamente
          // mientras siga sin membresías evita apropiarse de estado ajeno.
          await sql`
            DELETE FROM "user" AS usuario
            WHERE usuario.id = ${nuevoUsuarioId}
              AND usuario.email = ${config.adminEmail}
              AND NOT EXISTS (
                SELECT 1
                FROM member
                WHERE user_id = usuario.id
              )
          `;
        } catch (cleanupError: unknown) {
          throw new AggregateError(
            [error, cleanupError],
            "falló el seed y también la compensación de la identidad",
          );
        }
      }
      throw error;
    }
  } finally {
    await sql.end();
  }
}

export function seed(): Promise<{ tenantId: string; adminEmail: string }> {
  return provisionTenantAdmin({
    adminEmail: ADMIN_EMAIL,
    adminPassword: ADMIN_PASS,
    comuna: "Iquique",
    name: "Municipalidad de Iquique",
    region: "Tarapacá",
    slug: "iquique",
  });
}
