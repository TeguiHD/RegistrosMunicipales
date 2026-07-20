import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { selectiveJsonBodyParser } from "./selective-json-body-parser.js";

describe("selectiveJsonBodyParser", () => {
  it("parsea JSON en rutas de dominio", async () => {
    const app = express();
    app.use(selectiveJsonBodyParser);
    app.post("/custodia/prueba", (req, res) => {
      res.json({ body: req.body });
    });

    const response = await request(app)
      .post("/custodia/prueba")
      .send({ patente: "ABCD12" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ body: { patente: "ABCD12" } });
  });

  it("deja intactos el body y el stream de Better Auth", async () => {
    const app = express();
    app.use(selectiveJsonBodyParser);
    app.post("/api/auth", (req, res) => {
      let rawBody = "";
      req.setEncoding("utf8");
      req.on("data", (chunk: string) => {
        rawBody += chunk;
      });
      req.on("end", () => {
        res.json({
          fueParseado: req.body !== undefined,
          rawBody: JSON.parse(rawBody),
        });
      });
    });

    const response = await request(app)
      .post("/api/auth")
      .send({ email: "persona@iquique.cl" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      fueParseado: false,
      rawBody: { email: "persona@iquique.cl" },
    });
  });

  it("no confunde prefijos similares con una ruta de Better Auth", async () => {
    const app = express();
    app.use(selectiveJsonBodyParser);
    app.post("/api/authz", (req, res) => {
      res.json({ body: req.body });
    });

    const response = await request(app)
      .post("/api/authz")
      .send({ permiso: "custodia:leer" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      body: { permiso: "custodia:leer" },
    });
  });
});
