import { describe, expect, it } from "vitest";
import type { CategoryId } from "./monitoring-data";
import { decodeDashboardQuery, encodeDashboardQuery } from "./monitoring-query";

describe("query params del monitor", () => {
  it("codifica sólo filtros permitidos y nunca persiste parámetros ajenos ni texto libre", () => {
    const encoded = encodeDashboardQuery({
      categories: new Set<CategoryId>(["policial", "emergencia"]),
      subtype: "Accidente",
      status: "en-camino",
      priority: "alta",
      period: "custom",
      dateFrom: "2026-07-18",
      dateTo: "2026-07-20",
      selectedHour: 14,
      compareEnabled: true,
      showMarkers: false,
      showDensity: true,
    });
    const params = new URLSearchParams(encoded);

    expect(params.has("tenant")).toBe(false);
    expect(params.has("q")).toBe(false);
    expect(params.get("categories")).toBe("policial,emergencia");
    expect(params.get("subtype")).toBe("Accidente");
    expect(params.get("status")).toBe("en-camino");
    expect(params.get("priority")).toBe("alta");
    expect(params.get("from")).toBe("2026-07-18");
    expect(params.get("to")).toBe("2026-07-20");
    expect(params.get("hour")).toBe("14");
    expect(params.get("markers")).toBe("0");
    expect(params.get("density")).toBe("1");
    expect(params.get("compare")).toBe("1");
  });

  it("decodifica sólo valores permitidos y descarta rangos inválidos", () => {
    const decoded = decodeDashboardQuery(
      "?categories=policial,inventada&status=incorrecto&priority=alta&from=2026-02-31&to=2026-07-20&hour=29&q=ignorado",
    );

    expect([
      ...((decoded.categories as ReadonlySet<CategoryId>) ?? []),
    ]).toEqual(["policial"]);
    expect(decoded.status).toBeUndefined();
    expect(decoded.priority).toBe("alta");
    expect(decoded.dateFrom).toBeUndefined();
    expect(decoded.selectedHour).toBeUndefined();
    expect("query" in decoded).toBe(false);
  });

  it("representa explícitamente una selección vacía de categorías", () => {
    const decoded = decodeDashboardQuery("?categories=none");
    expect(decoded.categories?.size).toBe(0);
  });
});
