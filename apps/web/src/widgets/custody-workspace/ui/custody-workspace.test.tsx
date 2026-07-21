import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { CustodyWorkspace } from "./custody-workspace";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("CustodyWorkspace", () => {
  it("declara el alcance seguro y filtra el listado en memoria", () => {
    render(<CustodyWorkspace />);

    expect(
      screen.getByText(
        /Modo demostración · sin persistencia ni datos personales reales/i,
      ),
    ).toBeDefined();
    fireEvent.change(screen.getByLabelText("Buscar vehículos"), {
      target: { value: "FICT02" },
    });

    expect(screen.getAllByText("FICT02")).toHaveLength(2);
    expect(screen.getByText("1 de 7 registros")).toBeDefined();
  });

  it("muestra un error inline y enfoca la patente inválida", () => {
    render(<CustodyWorkspace />);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Nuevo ingreso" })[0]!,
    );
    fireEvent.change(screen.getByLabelText(/^Patente/), {
      target: { value: "---" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Registrar ingreso" }));

    expect(screen.getByText(/Use 4 letras y 2 números/i)).toBeDefined();
    expect(document.activeElement).toBe(screen.getByLabelText(/^Patente/));
  });

  it("registra pago antes de permitir una entrega", () => {
    render(<CustodyWorkspace />);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Abrir detalle de DEMO01" })[0]!,
    );

    expect(
      screen
        .getByRole("button", { name: "Registrar entrega" })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Registrar pago" }));
    fireEvent.change(screen.getByLabelText("Referencia de pago ficticia"), {
      target: { value: "PAGO-DEMO-101" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pago" }));

    const delivery = screen.getByRole("button", { name: "Registrar entrega" });
    expect(delivery.hasAttribute("disabled")).toBe(false);
    fireEvent.click(delivery);
    fireEvent.click(screen.getByRole("button", { name: "Confirmar entrega" }));

    expect(
      screen.getByText("Entrega registrada", { selector: "h3" }),
    ).toBeDefined();
  });

  it("rechaza evidencia sobredimensionada y conserva sólo metadatos válidos", () => {
    render(<CustodyWorkspace />);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Nuevo ingreso" })[0]!,
    );
    const input = screen.getByLabelText(/Fotos o PDF ficticios/i);
    const oversized = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      "exceso-demo.pdf",
      {
        type: "application/pdf",
      },
    );
    fireEvent.change(input, { target: { files: [oversized] } });
    expect(screen.getByText(/supera 5 MB/i)).toBeDefined();

    const valid = new File(["contenido ficticio"], "evidencia-demo.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(input, { target: { files: [valid] } });
    expect(screen.getByText("evidencia-demo.pdf")).toBeDefined();
    expect(screen.getByText(/application\/pdf/)).toBeDefined();
  });

  it("expone los flujos canónicos de subasta, remate y devolución", () => {
    render(<CustodyWorkspace />);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Abrir detalle de TEST03" })[0]!,
    );
    expect(
      screen.getByRole("button", { name: "Registrar subasta" }),
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Volver al listado" }));
    fireEvent.click(
      screen.getAllByRole("button", { name: "Abrir detalle de MOCK05" })[0]!,
    );
    expect(
      screen.getByRole("button", { name: "Registrar remate" }),
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Volver al listado" }));
    fireEvent.click(
      screen.getAllByRole("button", { name: "Abrir detalle de DEMO01" })[0]!,
    );
    expect(
      screen.getByRole("button", { name: "Registrar devolución de placa" }),
    ).toBeDefined();
  });

  it("imprime una superficie A4 propia con bloques de firma", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    render(<CustodyWorkspace />);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Abrir detalle de DEMO01" })[0]!,
    );

    expect(document.querySelector("#custody-print-act")).not.toBeNull();
    expect(screen.getByText("Inspector / ministro de fe")).toBeDefined();
    expect(screen.getByText("Encargado de custodia")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Imprimir acta A4" }));
    expect(print).toHaveBeenCalledOnce();
  });

  it("elimina parámetros y fragmentos no permitidos de la URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/custodia?vista=estadisticas&rut=12.345.678-9#patente-DEMO01",
    );
    render(<CustodyWorkspace />);

    await waitFor(() => {
      expect(window.location.search).toBe("?vista=estadisticas");
    });
    expect(window.location.hash).toBe("");
  });

  it("protege el borrador ante enlaces del shell y enfoca la nueva vista", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<CustodyWorkspace />);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Nuevo ingreso" })[0]!,
    );
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Nuevo ingreso" }),
    );
    fireEvent.change(screen.getByLabelText(/^Patente/), {
      target: { value: "SAFE88" },
    });
    const shellLink = document.createElement("a");
    shellLink.href = "/";
    shellLink.textContent = "Monitor";
    document.body.append(shellLink);
    const allowed = shellLink.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }),
    );

    expect(allowed).toBe(false);
    expect(confirm).toHaveBeenCalledWith(
      "Hay cambios sin guardar. ¿Deseas descartarlos?",
    );
    expect(
      screen.getByRole("heading", { name: "Nuevo ingreso" }),
    ).toBeDefined();
    shellLink.remove();
  });
});
