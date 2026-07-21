import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PwaRegistrar } from "./pwa-registrar";

const registration = {} as ServiceWorkerRegistration;

function installServiceWorker(register: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { register },
  });
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  Object.defineProperty(document, "readyState", {
    configurable: true,
    value: "complete",
  });
});

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-pwa-state");
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("PwaRegistrar", () => {
  it("registra aunque load ya haya ocurrido y publica el estado seguro", async () => {
    const register = vi.fn().mockResolvedValue(registration);
    installServiceWorker(register);

    render(<PwaRegistrar />);

    await waitFor(() =>
      expect(register).toHaveBeenCalledWith("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      }),
    );
    expect(document.documentElement.dataset.pwaState).toBe("ready");
  });

  it("expone un fallo diagnóstico sin lanzar datos ni errores al usuario", async () => {
    installServiceWorker(vi.fn().mockRejectedValue(new Error("fallo demo")));

    render(<PwaRegistrar />);

    await waitFor(() => {
      expect(document.documentElement.dataset.pwaState).toBe("error");
    });
  });
});
