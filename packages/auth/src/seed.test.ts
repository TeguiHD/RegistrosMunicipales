import { randomUUID } from "node:crypto";
import { createDbClient } from "@plataforma/db";
import { afterAll, describe, it, expect, vi } from "vitest";
import { auth, closeAuthDatabase } from "./auth.js";
import { provisionTenantAdmin, seed } from "./seed.js";

afterAll(async () => {
  await closeAuthDatabase();
});

describe("seed", () => {
  it("es idempotente: dos corridas no duplican Iquique", async () => {
    const a = await seed();
    const b = await seed();
    expect(a.tenantId).toBe(b.tenantId);
    expect(a.adminEmail).toBe(b.adminEmail);
  });

  it("jamás eleva una cuenta que pre-reclamó el correo admin", async () => {
    const suffix = randomUUID();
    const email = `preclaim-${suffix}@example.invalid`;
    const slug = `preclaim-${suffix}`;
    const url = process.env["DATABASE_URL"];
    if (!url) throw new Error("DATABASE_URL es obligatoria en este test");
    const { sql } = createDbClient(url);

    try {
      await auth.api.signUpEmail({
        body: {
          email,
          password: "Atacante-Iquique-2026!",
          name: "Cuenta preexistente",
        },
      });

      await expect(
        provisionTenantAdmin({
          adminEmail: email,
          adminPassword: "Admin-Iquique-2026!",
          comuna: "Iquique",
          name: "Municipalidad de prueba",
          region: "Tarapacá",
          slug,
        }),
      ).rejects.toThrow(/preexistía sin el aprovisionamiento admin completo/i);

      const escalamiento = await sql`
        SELECT 1
        FROM member AS membresia
        JOIN "user" AS usuario ON usuario.id = membresia.user_id
        WHERE usuario.email = ${email}
          AND membresia.role LIKE '%admin_municipal%'
      `;
      const tenant = await sql`
        SELECT 1 FROM organization WHERE slug = ${slug}
      `;
      expect(escalamiento).toHaveLength(0);
      expect(tenant).toHaveLength(0);
    } finally {
      await sql`DELETE FROM "user" WHERE email = ${email}`;
      await sql`DELETE FROM organization WHERE slug = ${slug}`;
      await sql.end();
    }
  });

  it("jamás reclama un tenant preexistente que no tiene el admin esperado", async () => {
    const suffix = randomUUID();
    const email = `tenant-preexistente-${suffix}@example.invalid`;
    const slug = `tenant-preexistente-${suffix}`;
    const tenantId = randomUUID();
    const url = process.env["DATABASE_URL"];
    if (!url) throw new Error("DATABASE_URL es obligatoria en este test");
    const { sql } = createDbClient(url);

    try {
      await sql`
        INSERT INTO organization (
          id, name, slug, comuna, region, created_at
        )
        VALUES (
          ${tenantId},
          'Tenant preexistente',
          ${slug},
          'Iquique',
          'Tarapacá',
          now()
        )
      `;

      await expect(
        provisionTenantAdmin({
          adminEmail: email,
          adminPassword: "Admin-Iquique-2026!",
          comuna: "Iquique",
          name: "Municipalidad de prueba",
          region: "Tarapacá",
          slug,
        }),
      ).rejects.toThrow(/preexistía sin el aprovisionamiento admin completo/i);

      const user = await sql`
        SELECT 1 FROM "user" WHERE email = ${email}
      `;
      const memberships = await sql`
        SELECT 1 FROM member WHERE organization_id = ${tenantId}
      `;
      expect(user).toHaveLength(0);
      expect(memberships).toHaveLength(0);
    } finally {
      await sql`DELETE FROM "user" WHERE email = ${email}`;
      await sql`DELETE FROM organization WHERE id = ${tenantId}`;
      await sql.end();
    }
  });

  it("rechaza una respuesta de registro que no identifica al usuario persistido", async () => {
    const suffix = randomUUID();
    const email = `race-${suffix}@example.invalid`;
    const slug = `race-${suffix}`;
    const url = process.env["DATABASE_URL"];
    if (!url) throw new Error("DATABASE_URL es obligatoria en este test");
    const { sql } = createDbClient(url);
    const signUpEmailReal = auth.api.signUpEmail;
    const spy = vi
      .spyOn(auth.api, "signUpEmail")
      .mockImplementationOnce(async (input) => {
        const registration = await signUpEmailReal(input);
        return {
          ...registration,
          user: {
            ...registration.user,
            id: randomUUID(),
          },
        };
      });

    try {
      await expect(
        provisionTenantAdmin({
          adminEmail: email,
          adminPassword: "Admin-Iquique-2026!",
          comuna: "Iquique",
          name: "Municipalidad de prueba",
          region: "Tarapacá",
          slug,
        }),
      ).rejects.toThrow(/no coincide con la persistida/i);

      const memberships = await sql`
        SELECT 1
        FROM member AS membresia
        JOIN "user" AS usuario ON usuario.id = membresia.user_id
        WHERE usuario.email = ${email}
      `;
      const tenant = await sql`
        SELECT 1 FROM organization WHERE slug = ${slug}
      `;
      const user = await sql`
        SELECT 1 FROM "user" WHERE email = ${email}
      `;
      expect(memberships).toHaveLength(0);
      expect(tenant).toHaveLength(0);
      expect(user).toHaveLength(0);
    } finally {
      spy.mockRestore();
      await sql`DELETE FROM "user" WHERE email = ${email}`;
      await sql`DELETE FROM organization WHERE slug = ${slug}`;
      await sql.end();
    }
  });
});
