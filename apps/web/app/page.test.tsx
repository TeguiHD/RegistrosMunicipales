import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import Page from "./page";

describe("Page raíz", () => {
  it("muestra el nombre de la plataforma", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { name: /Plataforma de Alertas/i })).toBeDefined();
  });
});
