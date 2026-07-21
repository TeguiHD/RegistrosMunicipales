import { describe, expect, it } from "vitest";
import {
  ESTADOS_CUSTODIA,
  TRANSICIONES,
  type EstadoCustodia,
} from "@plataforma/contracts";
import {
  STATUS_CODE_BY_LABEL,
  STATUS_OPTIONS,
  TRANSITION_TARGETS,
} from "./status-contract";

describe("contrato visual de estados de custodia", () => {
  it("mapea exhaustivamente los seis estados canónicos", () => {
    expect(Object.values(STATUS_CODE_BY_LABEL).toSorted()).toEqual(
      [...ESTADOS_CUSTODIA].toSorted(),
    );
    expect(STATUS_OPTIONS).toHaveLength(6);
  });

  it("mantiene la misma topología que @plataforma/contracts", () => {
    for (const label of STATUS_OPTIONS) {
      const code = STATUS_CODE_BY_LABEL[label] as EstadoCustodia;
      const targetCodes = TRANSITION_TARGETS[label].map(
        (target) => STATUS_CODE_BY_LABEL[target],
      );
      expect(targetCodes.toSorted()).toEqual(
        [...TRANSICIONES[code]].toSorted(),
      );
    }
  });
});
