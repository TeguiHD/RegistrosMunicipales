"use client";

import { useEffect } from "react";

export function PwaRegistrar() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;

    const publishState = (state: "ready" | "error") => {
      document.documentElement.dataset.pwaState = state;
      window.dispatchEvent(
        new CustomEvent("iquique:pwa-status", { detail: { state } }),
      );
    };

    const register = () => {
      // Este worker no cachea rutas ni datos operativos: evita persistir PII
      // antes de implementar la outbox cifrada y sus reglas de retención.
      void navigator.serviceWorker
        .register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        })
        .then(() => publishState("ready"))
        .catch(() => publishState("error"));
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => {
      window.removeEventListener("load", register);
      document.documentElement.removeAttribute("data-pwa-state");
    };
  }, []);

  return null;
}
