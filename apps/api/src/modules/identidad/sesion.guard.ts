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
import {
  SESSION_AUTH_API,
  type SessionAuthApi,
} from "./sesion-auth.token.js";
import type { SesionActual } from "./tipos-sesion.js";

type RequestConSesion = Request & { sesion?: SesionActual };

@Injectable()
export class SesionGuard implements CanActivate {
  constructor(
    @Inject(SESSION_AUTH_API)
    private readonly authApi: SessionAuthApi,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestConSesion>();
    const headers = fromNodeHeaders(request.headers);
    const resultado = await this.authApi.getSession({ headers });
    const session = resultado?.session;
    const tenantId = session?.activeOrganizationId?.trim();

    if (!session || !tenantId) {
      throw new UnauthorizedException(
        "Sesión inválida o sin organización activa",
      );
    }

    let miembro: Awaited<ReturnType<SessionAuthApi["getActiveMember"]>>;
    try {
      miembro = await this.authApi.getActiveMember({ headers });
    } catch (error: unknown) {
      if (error instanceof APIError) {
        throw new UnauthorizedException(
          "Sin membresía válida en la organización activa",
        );
      }
      throw error;
    }

    const rol =
      miembro && typeof miembro.role === "string"
        ? miembro.role.trim()
        : "";
    if (
      !miembro ||
      miembro.organizationId !== tenantId ||
      miembro.userId !== session.userId ||
      !rol
    ) {
      throw new UnauthorizedException(
        "Sin membresía válida en la organización activa",
      );
    }

    request.sesion = {
      userId: session.userId,
      tenantId,
      rol,
    };
    return true;
  }
}
