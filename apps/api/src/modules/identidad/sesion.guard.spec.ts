import { UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { APIError } from "better-auth";
import { describe, expect, it, vi } from "vitest";
import { SESSION_AUTH_API } from "./sesion-auth.token.js";
import { SesionGuard } from "./sesion.guard.js";

function contextFor(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

interface GuardFixtureOptions {
  session?: unknown;
  sessionError?: unknown;
  member?: unknown;
  memberError?: unknown;
}

async function createFixture(options: GuardFixtureOptions = {}) {
  const getSession = vi.fn(async (input: object) => {
    void input;
    if (options.sessionError !== undefined) throw options.sessionError;
    return options.session === undefined
      ? {
          session: { userId: "user-1", activeOrganizationId: "tenant-1" },
          user: { id: "user-1" },
        }
      : options.session;
  });
  const getActiveMember = vi.fn(async (input: object) => {
    void input;
    if (options.memberError !== undefined) throw options.memberError;
    return options.member === undefined
      ? {
          userId: "user-1",
          organizationId: "tenant-1",
          role: "digitador",
        }
      : options.member;
  });
  const moduleRef = await Test.createTestingModule({
    providers: [
      SesionGuard,
      {
        provide: SESSION_AUTH_API,
        useValue: { getSession, getActiveMember },
      },
    ],
  }).compile();

  return {
    guard: moduleRef.get(SesionGuard),
    getSession,
    getActiveMember,
  };
}

describe("SesionGuard", () => {
  it("verifica la sesión y puebla el contexto con usuario, tenant y rol", async () => {
    const { guard, getSession, getActiveMember } = await createFixture();
    const request: Record<string, unknown> = {
      headers: { cookie: "better-auth.session_token=token-de-prueba" },
    };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);

    expect(request["sesion"]).toEqual({
      userId: "user-1",
      tenantId: "tenant-1",
      rol: "digitador",
    });
    const sessionInput = getSession.mock.calls[0]?.[0] as
      { headers: { get(name: string): string | null } } | undefined;
    expect(sessionInput?.headers.get("cookie")).toBe(
      "better-auth.session_token=token-de-prueba",
    );
    expect(getActiveMember).toHaveBeenCalledWith({
      headers: sessionInput?.headers,
    });
  });

  it("lanza 401 y no consulta el miembro cuando no hay sesión", async () => {
    const { guard, getActiveMember } = await createFixture({ session: null });

    await expect(
      guard.canActivate(contextFor({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(getActiveMember).not.toHaveBeenCalled();
  });

  it("convierte un APIError 4xx de sesión en 401", async () => {
    const error = APIError.from("UNAUTHORIZED", {
      code: "INVALID_SESSION",
      message: "Invalid session",
    });
    const { guard, getActiveMember } = await createFixture({
      sessionError: error,
    });

    await expect(
      guard.canActivate(contextFor({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(getActiveMember).not.toHaveBeenCalled();
  });

  it("lanza 401 y no consulta el miembro cuando no hay organización activa", async () => {
    const { guard, getActiveMember } = await createFixture({
      session: {
        session: { userId: "user-1", activeOrganizationId: null },
        user: { id: "user-1" },
      },
    });

    await expect(
      guard.canActivate(contextFor({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(getActiveMember).not.toHaveBeenCalled();
  });

  it.each([
    ["usuario vacío", { userId: " ", activeOrganizationId: "tenant-1" }],
    [
      "usuario no canónico",
      { userId: " user-1 ", activeOrganizationId: "tenant-1" },
    ],
    [
      "tenant no canónico",
      { userId: "user-1", activeOrganizationId: " tenant-1 " },
    ],
  ])(
    "lanza 401 antes de consultar el miembro con %s",
    async (_caso, session) => {
      const { guard, getActiveMember } = await createFixture({
        session: { session, user: { id: session.userId } },
      });

      await expect(
        guard.canActivate(contextFor({ headers: {} })),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(getActiveMember).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      "organización",
      { userId: "user-1", organizationId: "tenant-ajeno", role: "digitador" },
    ],
    [
      "usuario",
      { userId: "user-ajeno", organizationId: "tenant-1", role: "digitador" },
    ],
    [
      "rol vacío",
      { userId: "user-1", organizationId: "tenant-1", role: "   " },
    ],
    [
      "rol ausente",
      { userId: "user-1", organizationId: "tenant-1", role: null },
    ],
    ["miembro ausente", null],
  ])("lanza 401 si el miembro no coincide por %s", async (_caso, member) => {
    const { guard } = await createFixture({ member });

    await expect(
      guard.canActivate(contextFor({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("convierte un APIError 4xx de miembro en 401", async () => {
    const error = APIError.from("BAD_REQUEST", {
      code: "MEMBER_NOT_FOUND",
      message: "Member not found",
    });
    const { guard } = await createFixture({ memberError: error });

    await expect(
      guard.canActivate(contextFor({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("propaga un APIError 5xx al consultar el miembro", async () => {
    const error = APIError.from("INTERNAL_SERVER_ERROR", {
      code: "DATABASE_UNAVAILABLE",
      message: "Database unavailable",
    });
    const { guard } = await createFixture({ memberError: error });

    await expect(guard.canActivate(contextFor({ headers: {} }))).rejects.toBe(
      error,
    );
  });

  it("no oculta errores inesperados al consultar el miembro", async () => {
    const error = new Error("fallo de infraestructura");
    const { guard } = await createFixture({ memberError: error });

    await expect(guard.canActivate(contextFor({ headers: {} }))).rejects.toBe(
      error,
    );
  });
});
