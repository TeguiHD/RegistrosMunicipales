import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { requiredTestDatabaseUrl } from "./test-database-url.js";

const ownerSql = postgres(requiredTestDatabaseUrl("DATABASE_URL"), { max: 1 });
const ROLLBACK = new Error("rollback-member-unique");

afterAll(async () => {
  await ownerSql.end();
});

describe("identidad de membresía", () => {
  it("impide dos membresías del mismo usuario en una organización", async () => {
    const suffix = randomUUID();
    const userId = `user-${suffix}`;
    const organizationId = `organization-${suffix}`;

    try {
      await ownerSql.begin(async (tx) => {
        await tx`
          INSERT INTO "user" (id, name, email)
          VALUES (
            ${userId},
            'Persona prueba',
            ${`member-${suffix}@example.invalid`}
          )
        `;
        await tx`
          INSERT INTO organization (
            id, name, slug, created_at
          )
          VALUES (
            ${organizationId},
            'Organización prueba',
            ${`member-${suffix}`},
            now()
          )
        `;
        await tx`
          INSERT INTO member (
            id, organization_id, user_id, role, created_at
          )
          VALUES (
            ${randomUUID()},
            ${organizationId},
            ${userId},
            'digitador',
            now()
          )
        `;

        await expect(
          tx.savepoint(
            (sp) =>
              sp`
              INSERT INTO member (
                id, organization_id, user_id, role, created_at
              )
              VALUES (
                ${randomUUID()},
                ${organizationId},
                ${userId},
                'consulta',
                now()
              )
            `,
          ),
        ).rejects.toThrow(/unique|duplicada|duplicate/i);

        throw ROLLBACK;
      });
    } catch (error) {
      if (error !== ROLLBACK) throw error;
    }
  });
});
