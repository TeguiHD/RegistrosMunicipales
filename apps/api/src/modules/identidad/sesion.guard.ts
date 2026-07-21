import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { APIError } from "better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request } from "express";
import { SESSION_AUTH_API, type SessionAuthApi } from "./sesion-auth.token.js";
import type { SesionActual } from "./tipos-sesion.js";

type RequestConSesion = Request & { sesion?: SesionActual };

function esApiErrorCliente(error: unknown): error is APIError {
  return (
    error instanceof APIError &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  );
}

@Injectable()
export class SesionGuard implements CanActivate {
  constructor(
    @Inject(SESSION_AUTH_API)
    private readonly authApi: SessionAuthApi,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestConSesion>();
    const headers = fromNodeHeaders(request.headers);
    let resultado: Awaited<ReturnType<SessionAuthApi["getSession"]>>;
    try {
      resultado = await this.authApi.getSession({ headers });
    } catch (error: unknown) {
      if (esApiErrorCliente(error)) {
        throw new UnauthorizedException("Sesión inválida");
      }
      throw error;
    }
    const session = resultado?.session;
    const rawTenantId = session?.activeOrganizationId;
    const rawUserId = session?.userId;
    const tenantId = typeof rawTenantId === "string" ? rawTenantId.trim() : "";
    const userId = typeof rawUserId === "string" ? rawUserId.trim() : "";

    if (
      !session ||
      !tenantId ||
      rawTenantId !== tenantId ||
      !userId ||
      rawUserId !== userId
    ) {
      throw new UnauthorizedException(
        "Sesión inválida o sin organización activa",
      );
    }

    let miembro: Awaited<ReturnType<SessionAuthApi["getActiveMember"]>>;
    try {
      miembro = await this.authApi.getActiveMember({ headers });
    } catch (error: unknown) {
      if (esApiErrorCliente(error)) {
        throw new UnauthorizedException(
          "Sin membresía válida en la organización activa",
        );
      }
      throw error;
    }

    const rol =
      miembro && typeof miembro.role === "string" ? miembro.role.trim() : "";
    if (
      !miembro ||
      miembro.organizationId !== tenantId ||
      miembro.userId !== userId ||
      !rol
    ) {
      throw new UnauthorizedException(
        "Sin membresía válida en la organización activa",
      );
    }

    request.sesion = {
      userId,
      tenantId,
      rol,
    };
    return true;
  }
}
