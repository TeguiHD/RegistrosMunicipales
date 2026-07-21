import { BotOff, DatabaseZap, MicOff, ShieldCheck } from "lucide-react";
import styles from "./custody-workspace.module.css";

export function DemoSafety() {
  return (
    <div className={styles.safetyGrid}>
      <aside
        className={styles.demoNotice}
        aria-label="Alcance de la demostración"
      >
        <ShieldCheck aria-hidden="true" size={20} />
        <div>
          <strong>
            Modo demostración · sin persistencia ni datos personales reales
          </strong>
          <p>
            Las operaciones viven sólo en memoria y no se envían al servidor. Al
            recargar, se restablecen.
          </p>
        </div>
      </aside>
      <aside
        className={styles.disabledCapabilities}
        aria-label="Capacidades deshabilitadas"
      >
        <div>
          <BotOff aria-hidden="true" size={17} />
          <span>Copiloto e IA</span>
        </div>
        <div>
          <MicOff aria-hidden="true" size={17} />
          <span>Voz</span>
        </div>
        <div>
          <DatabaseZap aria-hidden="true" size={17} />
          <span>Sincronización</span>
        </div>
        <p>
          Deshabilitados hasta contar con revisión humana, privacidad, auditoría
          y servicios seguros.
        </p>
      </aside>
    </div>
  );
}
