import { Readable } from "node:stream";
import type { Request, Response } from "express";
import { describe, expect, it } from "vitest";
import {
  AUTH_BODY_LIMIT_BYTES,
  selectiveJsonBodyParser,
} from "./selective-json-body-parser.js";

interface MiddlewareResult {
  error: { status?: number } | undefined;
  request: Request;
}

async function parseBody(
  path: string,
  chunks: string[],
  headers: Record<string, string>,
): Promise<MiddlewareResult> {
  const request = Readable.from(chunks) as unknown as Request;
  Object.assign(request, {
    headers,
    method: "POST",
    originalUrl: path,
    path,
    url: path,
  });

  let capturedError: { status?: number } | undefined;
  await new Promise<void>((resolve) => {
    selectiveJsonBodyParser(request, {} as Response, (error?: unknown) => {
      capturedError = error as { status?: number } | undefined;
      resolve();
    });
  });

  return { error: capturedError, request };
}

describe("selectiveJsonBodyParser", () => {
  it("parsea JSON en rutas de dominio", async () => {
    const body = JSON.stringify({ patente: "ABCD12" });
    const result = await parseBody("/custodia/prueba", [body], {
      "content-length": String(Buffer.byteLength(body)),
      "content-type": "application/json",
    });

    expect(result.error).toBeUndefined();
    expect(result.request.body).toEqual({ patente: "ABCD12" });
  });

  it("preserva el body de Better Auth como texto sin alterar su JSON", async () => {
    const body = JSON.stringify({ email: "persona@iquique.cl" });
    const result = await parseBody("/api/auth/sign-in/email", [body], {
      "content-length": String(Buffer.byteLength(body)),
      "content-type": "application/json",
    });

    expect(result.error).toBeUndefined();
    expect(typeof result.request.body).toBe("string");
    expect(JSON.parse(result.request.body as string)).toEqual({
      email: "persona@iquique.cl",
    });
  });

  it.each([
    {
      modo: "content-length",
      chunked: false,
      path: "/api/auth/sign-in/email",
    },
    {
      modo: "chunked con ruta en mayúsculas",
      chunked: true,
      path: "/API/AUTH/sign-in/email",
    },
  ])(
    "rechaza con 413 si Better Auth supera el límite vía $modo",
    async ({ chunked, path }) => {
      const body = "x".repeat(AUTH_BODY_LIMIT_BYTES + 1);
      const headers: Record<string, string> = chunked
        ? {
            "content-type": "application/json",
            "transfer-encoding": "chunked",
          }
        : {
            "content-length": String(Buffer.byteLength(body)),
            "content-type": "application/json",
          };
      const result = await parseBody(
        path,
        [body.slice(0, 32_768), body.slice(32_768)],
        headers,
      );

      expect(result.error?.status).toBe(413);
    },
  );

  it("no confunde prefijos similares con una ruta de Better Auth", async () => {
    const body = JSON.stringify({ permiso: "custodia:leer" });
    const result = await parseBody("/api/authz", [body], {
      "content-length": String(Buffer.byteLength(body)),
      "content-type": "application/json",
    });

    expect(result.error).toBeUndefined();
    expect(result.request.body).toEqual({
      permiso: "custodia:leer",
    });
  });
});
