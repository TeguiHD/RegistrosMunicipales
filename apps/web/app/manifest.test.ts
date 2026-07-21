import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("manifest PWA", () => {
  it("declara identidad, alcance e iconos instalables", () => {
    const value = manifest();

    expect(value.name).toBe("Plataforma Municipal de Iquique");
    expect(value.start_url).toBe("/");
    expect(value.scope).toBe("/");
    expect(value.display).toBe("standalone");
    expect(value.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sizes: "192x192", type: "image/png" }),
        expect.objectContaining({ sizes: "512x512", purpose: "maskable" }),
      ]),
    );
  });
});
