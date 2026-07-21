import Link from "next/link";
import { SearchX } from "lucide-react";
import styles from "./route-state.module.css";

export function RouteLoading() {
  return (
    <section
      className={styles.state}
      aria-label="Cargando contenido"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">Cargando…</span>
      <div className={styles.skeletonPanel} aria-hidden="true">
        <span className={styles.skeleton} />
        <span className={styles.skeleton} />
        <span className={styles.skeleton} />
      </div>
    </section>
  );
}

export function RouteNotFound() {
  return (
    <section className={styles.state}>
      <div className={styles.panel}>
        <span className={styles.icon}>
          <SearchX aria-hidden="true" />
        </span>
        <h1>Sección no encontrada</h1>
        <p>
          La dirección puede estar incompleta o la sección ya no está
          disponible.
        </p>
        <div className={styles.actions}>
          <Link className={styles.button} href="/">
            Ir al monitor
          </Link>
          <Link className={styles.link} href="/custodia">
            Ir a Custodia
          </Link>
        </div>
      </div>
    </section>
  );
}
