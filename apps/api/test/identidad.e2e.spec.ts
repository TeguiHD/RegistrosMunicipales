import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createDbClient } from "@plataforma/db";
import { selectiveJsonBodyParser } from "../src/shared/http/selective-json-body-parser.js";
import { resolveE2eDatabaseUrls } from "./database-test-guard.js";

describe("identidad (e2e)", () => {
  let app: INestApplication;
  let ownerUrl: string;
  const email = `t${Date.now()}@iquique.cl`;
  const password = "S3creto-Iquique!";

  beforeAll(async () => {
    ({ ownerUrl } = resolveE2eDatabaseUrls(process.env));
    const { AppModule } = await import("../src/app.module.js");
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication({ bodyParser: false });
    app.use(selectiveJsonBodyParser);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    // Limpieza: el test crea un usuario real contra la BD dedicada de tests
    // (no hay mock de better-auth). Se borra por el email exacto
    // capturado arriba para no acumular usuarios de prueba; session/account
    // caen solos por el "on delete cascade" de la FK a user.id.
    if (!ownerUrl) return;
    const { sql } = createDbClient(ownerUrl);
    try {
      await sql`delete from "user" where email = ${email}`;
    } finally {
      await sql.end();
    }
  });

  it("registra un usuario por email/password", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/auth/sign-up/email")
      .send({ email, password, name: "Test" });
    expect([200, 201]).toContain(res.status);
  });

  // Los casos de sign-in dependen del registro anterior (vitest ejecuta los
  // tests de un archivo en orden secuencial). Es el único camino que ejercita
  // verifyPassword (argon2id) a través de better-auth de punta a punta.
  it("inicia sesión con credenciales correctas", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/auth/sign-in/email")
      .send({ email, password });
    expect(res.status).toBe(200);
    expect(res.body.user?.email).toBe(email);
    expect(res.body.token).toBeTruthy();
  });

  it("rechaza el sign-in con password incorrecta", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/auth/sign-in/email")
      .send({ email, password: "incorrecta-123!" });
    expect(res.status).toBe(401);
  });
});
