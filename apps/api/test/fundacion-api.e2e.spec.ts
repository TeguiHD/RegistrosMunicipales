import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { createDbClient, withTenant } from "@plataforma/db";
import type { Sql } from "postgres";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { APP_SQL } from "../src/shared/db/index.js";
import { selectiveJsonBodyParser } from "../src/shared/http/selective-json-body-parser.js";

interface IdentidadPrueba {
  email: string;
  organizationId: string;
  role: string;
  userId: string;
}

const ownerUrl =
  process.env["DATABASE_URL"] ??
  "postgres://alertas:alertas_dev@localhost:5432/alertas";
const password = "P4tio-Iquique-2026!";
const runId = randomUUID();

describe("fundación API (e2e)", () => {
  let app: INestApplication;
  let ownerSql: Sql;
  let appSql: Sql;
  let permitido: IdentidadPrueba;
  let denegado: IdentidadPrueba;
  const organizationIds: string[] = [];
  const emails: string[] = [];

  async function crearIdentidad(role: string): Promise<IdentidadPrueba> {
    const suffix = randomUUID();
    const email = `fase2a-${suffix}@example.invalid`;
    const organizationId = randomUUID();
    organizationIds.push(organizationId);
    emails.push(email);

    await ownerSql`
      INSERT INTO organization (
        id, name, slug, comuna, region, created_at
      )
      VALUES (
        ${organizationId},
        ${`Municipalidad prueba ${suffix}`},
        ${`fase2a-${suffix}`},
        'Iquique',
        'Tarapacá',
        now()
      )
    `;

    const signup = await request(app.getHttpServer())
      .post("/api/auth/sign-up/email")
      .send({ email, password, name: `Persona ${suffix}` });
    if (![200, 201].includes(signup.status)) {
      throw new Error(
        `No se pudo crear la identidad e2e (${signup.status}): ${JSON.stringify(signup.body)}`,
      );
    }

    const usuarios = await ownerSql`
      SELECT id
      FROM "user"
      WHERE email = ${email}
      LIMIT 1
    `;
    const userId = usuarios[0]?.["id"];
    if (typeof userId !== "string") {
      throw new Error(`Better Auth no persistió el usuario e2e ${email}`);
    }

    await ownerSql`
      INSERT INTO member (
        id, organization_id, user_id, role, created_at
      )
      VALUES (
        ${randomUUID()},
        ${organizationId},
        ${userId},
        ${role},
        now()
      )
    `;

    const identidad = { email, organizationId, role, userId };
    return identidad;
  }

  async function iniciarSesion(identidad: IdentidadPrueba) {
    const agent = request.agent(app.getHttpServer());
    const signin = await agent
      .post("/api/auth/sign-in/email")
      .send({ email: identidad.email, password });
    expect(signin.status).toBe(200);
    expect(signin.headers["set-cookie"]).toBeTruthy();

    const sesion = await agent.get("/api/auth/get-session");
    expect(sesion.status).toBe(200);
    expect(sesion.body.session?.userId).toBe(identidad.userId);
    expect(sesion.body.session?.activeOrganizationId ?? null).toBeNull();

    return agent;
  }

  async function activarOrganizacion(
    agent: ReturnType<typeof request.agent>,
    organizationId: string,
  ): Promise<void> {
    const response = await agent
      .post("/api/auth/organization/set-active")
      .send({ organizationId });
    expect(response.status).toBe(200);
    expect(response.body.id).toBe(organizationId);
    expect(response.headers["set-cookie"]).toBeTruthy();

    const sesion = await agent.get("/api/auth/get-session");
    expect(sesion.status).toBe(200);
    expect(sesion.body.session?.activeOrganizationId).toBe(organizationId);
  }

  async function cantidadPingsEnTenant(
    tenantId: string,
    actorId: string,
  ): Promise<number> {
    const filas = await withTenant(appSql, tenantId, async (tx) =>
      tx`
        SELECT count(*)::int AS total
        FROM bitacora_auditoria
        WHERE tenant_id = ${tenantId}
          AND actor_id = ${actorId}
          AND accion = 'ping'
          AND recurso = 'custodia'
      `,
    );
    return Number(filas[0]?.["total"] ?? 0);
  }

  function cantidadPings(identidad: IdentidadPrueba): Promise<number> {
    return cantidadPingsEnTenant(identidad.organizationId, identidad.userId);
  }

  beforeAll(async () => {
    ownerSql = createDbClient(ownerUrl).sql;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    app.use(selectiveJsonBodyParser);
    await app.init();
    appSql = app.get<Sql>(APP_SQL);

    permitido = await crearIdentidad("admin_municipal");
    denegado = await crearIdentidad("sin_permiso");
  });

  afterAll(async () => {
    const errores: unknown[] = [];
    try {
      await app?.close();
    } catch (error) {
      errores.push(error);
    }

    if (ownerSql) {
      for (const organizationId of organizationIds) {
        try {
          await ownerSql`
            DELETE FROM organization
            WHERE id = ${organizationId}
          `;
        } catch (error) {
          errores.push(error);
        }
      }
      for (const email of emails) {
        try {
          await ownerSql`
            DELETE FROM "user"
            WHERE email = ${email}
          `;
        } catch (error) {
          errores.push(error);
        }
      }
      try {
        await ownerSql.end();
      } catch (error) {
        errores.push(error);
      }
    }

    if (errores.length > 0) {
      throw new AggregateError(errores, "Falló la limpieza del e2e");
    }
  });

  it("responde 401 sin sesión", async () => {
    const response = await request(app.getHttpServer()).get("/custodia/ping");

    expect(response.status).toBe(401);
  });

  it("responde 401 mientras la sesión no tenga organización activa", async () => {
    const agent = await iniciarSesion(permitido);

    const response = await agent.get("/custodia/ping");

    expect(response.status).toBe(401);
    expect(await cantidadPings(permitido)).toBe(0);
  });

  it("rechaza activar una organización ajena y mantiene el dominio en 401", async () => {
    const agent = await iniciarSesion(permitido);
    const activacion = await agent
      .post("/api/auth/organization/set-active")
      .send({ organizationId: denegado.organizationId });

    expect(activacion.status).toBe(403);
    expect((await agent.get("/custodia/ping")).status).toBe(401);
    expect(await cantidadPings(permitido)).toBe(0);
    expect(await cantidadPings(denegado)).toBe(0);
  });

  it("responde 403 para un rol desconocido y no audita", async () => {
    const agent = await iniciarSesion(denegado);
    await activarOrganizacion(agent, denegado.organizationId);

    const response = await agent.get("/custodia/ping");

    expect(response.status).toBe(403);
    expect(await cantidadPings(denegado)).toBe(0);
  });

  it("toma tenant y rol de la sesión, responde 200 y registra auditoría", async () => {
    const agent = await iniciarSesion(permitido);
    await activarOrganizacion(agent, permitido.organizationId);
    const pingsAntes = await cantidadPings(permitido);
    const pingsTenantInyectadoAntes = await cantidadPingsEnTenant(
      runId,
      permitido.userId,
    );

    const response = await agent
      .get(`/custodia/ping?tenantId=${runId}`)
      .set("x-tenant-id", runId);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      tenantId: permitido.organizationId,
      rol: "admin_municipal",
    });
    expect(await cantidadPings(permitido)).toBe(pingsAntes + 1);
    expect(
      await cantidadPingsEnTenant(runId, permitido.userId),
    ).toBe(pingsTenantInyectadoAntes);
  });
});
