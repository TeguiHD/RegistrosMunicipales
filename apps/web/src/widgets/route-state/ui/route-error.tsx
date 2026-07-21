"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import styles from "./route-state.module.css";

export function RouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className={styles.state} role="alert">
      <div className={styles.panel}>
        <span className={styles.icon}>
          <AlertTriangle aria-hidden="true" />
        </span>
        <h1>No pudimos cargar esta sección</h1>
        <p>
          La información no se modificó. Reintenta; si el problema continúa,
          informa al equipo de soporte municipal.
        </p>
        <div className={styles.actions}>
          <button className={styles.button} type="button" onClick={reset}>
            Reintentar carga
          </button>
          <Link className={styles.link} href="/">
            Volver al monitor
          </Link>
        </div>
      </div>
    </section>
  );
}
