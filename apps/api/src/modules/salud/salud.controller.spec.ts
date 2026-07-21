import { describe, it, expect, beforeAll, vi } from "vitest";
import { Test } from "@nestjs/testing";
import { APP_SQL } from "../../shared/db/index.js";
import { SaludController } from "./salud.controller.js";

describe("SaludController", () => {
  let controller: SaludController;
  const sql = vi.fn(async () => [{ disponible: true }]);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [SaludController],
      providers: [{ provide: APP_SQL, useValue: sql }],
    }).compile();
    controller = mod.get(SaludController);
  });

  it("GET /health responde ok", () => {
    expect(controller.health()).toEqual({ status: "ok" });
  });

  it("GET /health/db usa el pool app_role y no revela versiones", async () => {
    await expect(controller.db()).resolves.toEqual({ status: "ok" });
    expect(sql).toHaveBeenCalledOnce();
  });
});
