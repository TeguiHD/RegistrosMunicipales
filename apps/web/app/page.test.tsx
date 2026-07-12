import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import Page from "./page";

afterEach(cleanup);

describe("Page raíz", () => {
  it("muestra el centro de monitoreo operativo", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { name: "Centro de monitoreo" })).toBeDefined();
    expect(screen.getByText("Historial de eventos")).toBeDefined();
  });
});
