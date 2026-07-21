import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MonitoringDashboard } from "./monitoring-dashboard";

beforeEach(() => {
  window.history.replaceState({}, "", "/");
});

afterEach(cleanup);

describe("MonitoringDashboard", () => {
  it("presenta la fuente demostrativa y las ocho categorías sin afirmar tiempo real", () => {
    render(<MonitoringDashboard />);

    expect(
      screen.getByRole("heading", { name: "Centro de monitoreo" }),
    ).toBeDefined();
    expect(screen.getByText("Datos de demostración")).toBeDefined();
    expect(screen.queryByText(/en vivo/i)).toBeNull();
    expect(
      screen.getAllByRole("button", { name: /Filtrar categoría/ }),
    ).toHaveLength(8);
  });

  it("filtra por texto y restablece la vista con limpiar filtros", () => {
    render(<MonitoringDashboard />);
    const search = screen.getByLabelText("Buscar eventos") as HTMLInputElement;

    fireEvent.change(search, { target: { value: "ZOFRI" } });
    expect(screen.getByText("Acceso sur")).toBeDefined();
    expect(screen.queryByText("Plaza Prat")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(search.value).toBe("");
    expect(screen.getByText("Plaza Prat")).toBeDefined();
  });

  it("combina categoría, estado y prioridad con controles accesibles", () => {
    render(<MonitoringDashboard />);
    const policial = screen.getByRole("button", {
      name: "Filtrar categoría Policial",
    });

    fireEvent.click(policial);
    expect(policial.getAttribute("aria-pressed")).toBe("false");
    expect(
      screen.queryByText(
        "Alerta de robo en comercio con patrulla en atención.",
      ),
    ).toBeNull();

    fireEvent.change(screen.getByLabelText("Filtrar por estado"), {
      target: { value: "en-camino" },
    });
    fireEvent.change(screen.getByLabelText("Filtrar por prioridad"), {
      target: { value: "alta" },
    });
    expect(screen.getByText("2 resultados ordenados por fecha")).toBeDefined();
  });

  it("amplía el período usando rangos deterministas", () => {
    render(<MonitoringDashboard />);
    expect(
      screen.queryByText("Altercado controlado sin necesidad de derivación."),
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "7 días" }));
    expect(
      screen.getByText("Altercado controlado sin necesidad de derivación."),
    ).toBeDefined();
  });

  it("ofrece el preset Ayer y mantiene la fecha local determinista", () => {
    render(<MonitoringDashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Ayer" }));

    expect(
      screen.getByText("Altercado controlado sin necesidad de derivación."),
    ).toBeDefined();
    expect(screen.getByText("1 resultado ordenado por fecha")).toBeDefined();
    expect(
      screen.queryByText(
        "Alerta de robo en comercio con patrulla en atención.",
      ),
    ).toBeNull();
  });

  it("filtra por los subtipos disponibles", () => {
    render(<MonitoringDashboard />);
    fireEvent.change(screen.getByLabelText("Filtrar por subtipo"), {
      target: { value: "Hurto" },
    });

    expect(
      screen.getByText("Procedimiento preventivo por alerta de hurto."),
    ).toBeDefined();
    expect(screen.getByText("1 resultado ordenado por fecha")).toBeDefined();
    expect(
      screen.queryByText(
        "Alerta de robo en comercio con patrulla en atención.",
      ),
    ).toBeNull();
  });

  it("compara contra el período anterior con semántica menor-es-mejor", () => {
    render(<MonitoringDashboard />);
    const compare = screen.getByRole("button", { name: "Comparar período" });
    fireEvent.click(compare);

    const openKpi = screen.getByText("Operativos abiertos").closest("article");
    const responseKpi = screen
      .getByText("Respuesta promedio")
      .closest("article");
    expect(openKpi?.textContent).toContain("↑ 6 · desfavorable");
    expect(responseKpi?.textContent).toContain(
      "Sin cambio vs. período anterior",
    );
    expect(compare.getAttribute("aria-pressed")).toBe("true");
  });

  it("sincroniza selección entre marcador e historial", () => {
    render(<MonitoringDashboard />);
    const historyEvent = screen.getByText("Plaza Prat").closest("button");
    const policeMarker = screen.getByRole("button", {
      name: /Seleccionar Policial: Alerta de robo/,
    });

    fireEvent.click(policeMarker);
    expect(historyEvent?.getAttribute("aria-pressed")).toBe("true");

    const emergencyHistoryEvent = screen
      .getByText("Costanera")
      .closest("button");
    fireEvent.click(emergencyHistoryEvent as HTMLButtonElement);
    const emergencyMarker = screen.getByRole("button", {
      name: /Seleccionar Emergencia 1520: Colisión vial/,
    });
    expect(emergencyMarker.getAttribute("aria-pressed")).toBe("true");
  });

  it("expone fuente, unidad, derivación y vehículo sólo en el detalle seleccionado", () => {
    render(<MonitoringDashboard />);
    fireEvent.click(
      screen.getByRole("button", {
        name: /Seleccionar Policial: Alerta de robo/,
      }),
    );
    const policeDetail = screen.getByRole("region", { name: "Plaza Prat" });
    expect(within(policeDetail).getByText("Central municipal")).toBeDefined();
    expect(within(policeDetail).getByText("Unidad Centro 04")).toBeDefined();

    fireEvent.click(
      screen.getByText("Avenida Héroes").closest("button") as HTMLButtonElement,
    );
    const transitDetail = screen.getByRole("region", {
      name: "Avenida Héroes",
    });
    expect(within(transitDetail).getByText(/DEM-07/)).toBeDefined();

    fireEvent.click(
      screen
        .getByText("Mercado Centenario")
        .closest("button") as HTMLButtonElement,
    );
    const socialDetail = screen.getByRole("region", {
      name: "Mercado Centenario",
    });
    expect(
      within(socialDetail).getByText("Red de apoyo municipal"),
    ).toBeDefined();
  });

  it("permite alternar marcadores y densidad sin ocultar el contexto del mapa", () => {
    render(<MonitoringDashboard />);
    const markers = screen.getByRole("button", { name: "Marcadores" });
    const density = screen.getByRole("button", { name: "Densidad" });

    fireEvent.click(markers);
    expect(markers.getAttribute("aria-pressed")).toBe("false");
    expect(
      screen.queryByRole("button", {
        name: /Seleccionar Policial: Alerta de robo/,
      }),
    ).toBeNull();
    expect(
      screen.getByRole("region", { name: /Mapa esquemático de Iquique/ }),
    ).toBeDefined();

    fireEvent.click(density);
    expect(density.getAttribute("aria-pressed")).toBe("true");
  });

  it("cruza una barra horaria con mapa e historial y permite deseleccionarla", () => {
    render(<MonitoringDashboard />);
    const hour = screen.getByRole("button", { name: "14:00, 2 eventos" });

    fireEvent.click(hour);
    expect(hour.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("2 resultados ordenados por fecha")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Quitar hora" }));
    expect(screen.getByText("12 resultados ordenados por fecha")).toBeDefined();
  });

  it("muestra un vacío útil cuando ningún evento coincide", () => {
    render(<MonitoringDashboard />);
    fireEvent.change(screen.getByLabelText("Buscar eventos"), {
      target: { value: "resultado inexistente" },
    });

    expect(screen.getByRole("status").textContent).toContain(
      "Sin eventos para estos filtros",
    );
  });

  it("sincroniza filtros no sensibles con la URL y mantiene la búsqueda sólo en memoria", async () => {
    window.history.replaceState(
      {},
      "",
      "/?tenant=valor-ajeno&q=consulta-previa",
    );
    render(<MonitoringDashboard />);
    fireEvent.click(
      screen.getByRole("button", { name: "Filtrar categoría Policial" }),
    );
    fireEvent.change(screen.getByLabelText("Buscar eventos"), {
      target: { value: "consulta sensible" },
    });

    await waitFor(() => {
      const params = new URLSearchParams(window.location.search);
      expect(params.get("categories")).not.toContain("policial");
      expect(params.has("tenant")).toBe(false);
      expect(params.has("q")).toBe(false);
      expect(window.location.search).not.toContain("consulta");
    });
  });
});
