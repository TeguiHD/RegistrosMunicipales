import type { Auth } from "@plataforma/auth";

export const SESSION_AUTH_API = Symbol("SESSION_AUTH_API");

export type SessionAuthApi = Pick<
  Auth["api"],
  "getSession" | "getActiveMember"
>;
