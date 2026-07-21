import { describe, expect, it } from "vitest";
import {
  buildCustodyCsv,
  canTransition,
  filterVehicles,
  normalizePlate,
  validateVehicleDraft,
} from "./custody";
import { DEMO_TODAY, demoVehicles } from "./demo-data";

describe("reglas de la demostración de custodia", () => {
  it("normaliza y valida una patente chilena sin aceptar texto arbitrario", () => {
    expect(normalizePlate(" demo-01 ")).toBe("DEMO01");
    expect(
      validateVehicleDraft({ ...demoVehicles[0]!, plate: "----" }),
    ).toMatchObject({
      plate: expect.any(String),
    });
  });

  it("combina búsqueda, estado, entidad y fechas", () => {
    const result = filterVehicles(demoVehicles, {
      query: "FICT",
      status: "Ingresado",
      entity: "Inspectores Municipales",
      startDate: "2026-05-01",
      endDate: "2026-07-20",
    });

    expect(result.map((vehicle) => vehicle.id)).toEqual(["CUST-DEMO-002"]);
  });

  it("impide entregar sin pago y habilita remate sólo tras 30 días", () => {
    const recent = demoVehicles.find(
      (vehicle) => vehicle.id === "CUST-DEMO-001",
    )!;
    const overdue = demoVehicles.find(
      (vehicle) => vehicle.id === "CUST-DEMO-002",
    )!;

    expect(canTransition(recent, "Entregado", DEMO_TODAY).ok).toBe(false);
    expect(canTransition(recent, "Apto para remate", DEMO_TODAY).ok).toBe(
      false,
    );
    expect(canTransition(overdue, "Apto para remate", DEMO_TODAY).ok).toBe(
      true,
    );
  });

  it("respeta la máquina canónica de subasta, remate y devolución de placa", () => {
    const entered = demoVehicles.find(
      (vehicle) => vehicle.status === "Ingresado",
    )!;
    const eligible = demoVehicles.find(
      (vehicle) => vehicle.status === "Apto para remate",
    )!;
    const auction = demoVehicles.find(
      (vehicle) => vehicle.status === "Subasta",
    )!;
    const terminal = demoVehicles.find(
      (vehicle) => vehicle.status === "Rematado",
    )!;

    expect(canTransition(eligible, "Subasta", DEMO_TODAY).ok).toBe(true);
    expect(canTransition(auction, "Rematado", DEMO_TODAY).ok).toBe(true);
    expect(canTransition(entered, "Devolución de placa", DEMO_TODAY).ok).toBe(
      true,
    );
    expect(canTransition(auction, "Devolución de placa", DEMO_TODAY).ok).toBe(
      false,
    );
    expect(canTransition(terminal, "Entregado", DEMO_TODAY).ok).toBe(false);
  });

  it("neutraliza fórmulas al exportar CSV", () => {
    const csv = buildCustodyCsv(
      [
        {
          ...demoVehicles[0]!,
          ownerAlias: '=HYPERLINK("https://example.invalid")',
        },
      ],
      DEMO_TODAY,
    );

    expect(csv).toContain("'=HYPERLINK");
    expect(csv).not.toContain('\n"=HYPERLINK');
  });
});
