import { describe, it, expect, beforeAll } from "vitest";
import { Test } from "@nestjs/testing";
import { SaludController } from "./salud.controller.js";

describe("SaludController", () => {
  let controller: SaludController;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ controllers: [SaludController] }).compile();
    controller = mod.get(SaludController);
  });

  it("GET /health responde ok", () => {
    expect(controller.health()).toEqual({ status: "ok" });
  });
});
