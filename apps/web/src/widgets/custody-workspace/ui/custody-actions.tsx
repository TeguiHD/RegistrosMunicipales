import {
  Banknote,
  Ban,
  CircleCheck,
  CreditCard,
  Gavel,
  Hammer,
  Landmark,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { DEMO_TODAY } from "../model/demo-data";
import { canTransition, isTerminalStatus } from "../model/custody";
import { TRANSITION_TARGETS } from "../model/status-contract";
import type { CustodyStatus, CustodyVehicle } from "../model/types";
import baseStyles from "./custody-workspace.module.css";
import actionStyles from "./custody-actions.module.css";
import { DemoDialog } from "./demo-dialog";

const styles = { ...baseStyles, ...actionStyles };
type Action = "payment" | "annul" | CustodyStatus | null;

const transitionContent = {
  "Apto para remate": {
    label: "Marcar apto para remate",
    title: "Marcar apto para remate",
    description:
      "La regla de 30 días es demostrativa y requiere revisión jurídica real.",
    event: "Apto para remate",
    detail: "Cambio demostrativo sujeto a validación jurídica real.",
    Icon: Gavel,
  },
  Subasta: {
    label: "Registrar subasta",
    title: "Confirmar subasta",
    description: "Se agregará un hito ficticio de subasta al expediente.",
    event: "Subasta registrada",
    detail: "Subasta ficticia confirmada sólo en memoria.",
    Icon: Landmark,
  },
  Rematado: {
    label: "Registrar remate",
    title: "Confirmar remate",
    description: "Rematado es un estado terminal de esta demostración.",
    event: "Remate registrado",
    detail: "Cierre ficticio mediante remate.",
    Icon: Hammer,
  },
  Entregado: {
    label: "Registrar entrega",
    title: "Confirmar entrega",
    description:
      "La entrega requiere un pago ficticio previo y cerrará el expediente.",
    event: "Entrega registrada",
    detail: "Entrega demostrativa confirmada con pago ficticio previo.",
    Icon: CircleCheck,
  },
  "Devolución de placa": {
    label: "Registrar devolución de placa",
    title: "Confirmar devolución de placa",
    description: "La devolución de placa cerrará este expediente demostrativo.",
    event: "Devolución de placa",
    detail: "Cierre ficticio por devolución de placa.",
    Icon: CreditCard,
  },
} satisfies Record<
  Exclude<CustodyStatus, "Ingresado">,
  {
    label: string;
    title: string;
    description: string;
    event: string;
    detail: string;
    Icon: typeof Gavel;
  }
>;

type CustodyActionsProps = {
  vehicle: CustodyVehicle;
  onUpdate: (vehicle: CustodyVehicle) => void;
};

export function CustodyActions({ vehicle, onUpdate }: CustodyActionsProps) {
  const [action, setAction] = useState<Action>(null);
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentDate, setPaymentDate] = useState(DEMO_TODAY);
  const [annulmentReason, setAnnulmentReason] = useState("");
  const [error, setError] = useState("");
  const terminal = isTerminalStatus(vehicle.status);
  const targets = TRANSITION_TARGETS[vehicle.status];

  const event = (title: string, detail: string, date = DEMO_TODAY) => ({
    id: `EV-DEMO-${Date.now()}-${title}`,
    date,
    title,
    detail,
  });

  const close = () => {
    setAction(null);
    setError("");
  };

  const savePayment = (submitEvent: FormEvent) => {
    submitEvent.preventDefault();
    if (!paymentReference.trim() || !paymentDate) {
      setError("Ingrese referencia y fecha del pago ficticio.");
      return;
    }
    onUpdate({
      ...vehicle,
      paymentReference: paymentReference.trim(),
      paymentDate,
      timeline: [
        ...vehicle.timeline,
        event(
          "Pago registrado",
          "Comprobante ficticio asociado al expediente.",
          paymentDate,
        ),
      ],
    });
    close();
  };

  const transition = (target: CustodyStatus) => {
    const check = canTransition(vehicle, target, DEMO_TODAY);
    if (!check.ok) {
      setError(check.reason);
      return;
    }
    const content = transitionContent[target as keyof typeof transitionContent];
    onUpdate({
      ...vehicle,
      status: target,
      deliveryDate:
        target === "Entregado" || target === "Devolución de placa"
          ? DEMO_TODAY
          : vehicle.deliveryDate,
      timeline: [...vehicle.timeline, event(content.event, content.detail)],
    });
    close();
  };

  const annul = (submitEvent: FormEvent) => {
    submitEvent.preventDefault();
    if (annulmentReason.trim().length < 8) {
      setError("Explique el motivo con al menos 8 caracteres.");
      return;
    }
    onUpdate({
      ...vehicle,
      isAnnulled: true,
      annulledAt: DEMO_TODAY,
      annulmentReason: annulmentReason.trim(),
      timeline: [
        ...vehicle.timeline,
        event("Registro anulado", annulmentReason.trim()),
      ],
    });
    close();
  };

  return (
    <>
      <section
        className={styles.actionPanel}
        aria-labelledby="custody-actions-title"
      >
        <div>
          <p className={styles.overline}>Acciones controladas</p>
          <h2 id="custody-actions-title">Siguiente paso</h2>
        </div>
        <div className={styles.actionButtons}>
          <button
            className={styles.secondaryButton}
            disabled={
              terminal ||
              vehicle.isAnnulled ||
              Boolean(vehicle.paymentReference)
            }
            onClick={() => setAction("payment")}
            type="button"
          >
            <Banknote aria-hidden="true" size={17} />{" "}
            {vehicle.paymentReference ? "Pago registrado" : "Registrar pago"}
          </button>
          {targets.map((target) => {
            const content =
              transitionContent[target as keyof typeof transitionContent];
            const check = canTransition(vehicle, target, DEMO_TODAY);
            return (
              <button
                aria-describedby={!check.ok ? `help-${target}` : undefined}
                className={
                  target === "Entregado"
                    ? styles.primaryButton
                    : styles.secondaryButton
                }
                disabled={!check.ok}
                key={target}
                onClick={() => setAction(target)}
                type="button"
              >
                <content.Icon aria-hidden="true" size={17} /> {content.label}
              </button>
            );
          })}
          <button
            className={styles.dangerButton}
            disabled={terminal || vehicle.isAnnulled}
            onClick={() => setAction("annul")}
            type="button"
          >
            <Ban aria-hidden="true" size={17} />{" "}
            {vehicle.isAnnulled ? "Registro anulado" : "Anular con motivo"}
          </button>
        </div>
        {targets.map((target) => {
          const check = canTransition(vehicle, target, DEMO_TODAY);
          return !check.ok ? (
            <p className={styles.actionHelp} id={`help-${target}`} key={target}>
              {
                transitionContent[target as keyof typeof transitionContent]
                  .label
              }
              : {check.reason}
            </p>
          ) : null;
        })}
        <p className={styles.actionHelp}>
          No existe borrado físico. La anulación conserva el estado contractual
          y agrega motivo y evento.
        </p>
      </section>

      {action === "payment" && (
        <DemoDialog
          description="Este comprobante sólo modifica el estado en memoria."
          onClose={close}
          title="Registrar pago ficticio"
        >
          <form className={styles.dialogForm} onSubmit={savePayment}>
            <label>
              Referencia de pago ficticia
              <input
                autoComplete="off"
                maxLength={60}
                name="payment-reference"
                onChange={(item) => setPaymentReference(item.target.value)}
                placeholder="PAGO-DEMO-999"
                required
                value={paymentReference}
              />
            </label>
            <label>
              Fecha de pago
              <input
                name="payment-date"
                onChange={(item) => setPaymentDate(item.target.value)}
                required
                type="date"
                value={paymentDate}
              />
            </label>
            {error && (
              <p className={styles.fieldError} role="alert">
                {error}
              </p>
            )}
            <div className={styles.dialogActions}>
              <button
                className={styles.ghostButton}
                onClick={close}
                type="button"
              >
                Cancelar
              </button>
              <button className={styles.primaryButton} type="submit">
                Confirmar pago
              </button>
            </div>
          </form>
        </DemoDialog>
      )}

      {action &&
        action !== "payment" &&
        action !== "annul" &&
        action !== "Ingresado" && (
          <DemoDialog
            description={transitionContent[action].description}
            onClose={close}
            title={transitionContent[action].title}
          >
            {error && (
              <p className={styles.fieldError} role="alert">
                {error}
              </p>
            )}
            <div className={styles.dialogActions}>
              <button
                className={styles.ghostButton}
                onClick={close}
                type="button"
              >
                Volver
              </button>
              <button
                className={styles.primaryButton}
                onClick={() => transition(action)}
                type="button"
              >
                {transitionContent[action].label.replace(
                  /^(Registrar|Marcar)/,
                  "Confirmar",
                )}
              </button>
            </div>
          </DemoDialog>
        )}

      {action === "annul" && (
        <DemoDialog
          description="El estado contractual se conserva y la razón queda visible en la línea de tiempo."
          onClose={close}
          title="Anular registro"
        >
          <form className={styles.dialogForm} onSubmit={annul}>
            <label>
              Motivo de anulación
              <textarea
                maxLength={500}
                name="annulment-reason"
                onChange={(item) => setAnnulmentReason(item.target.value)}
                required
                rows={4}
                value={annulmentReason}
              />
            </label>
            {error && (
              <p className={styles.fieldError} role="alert">
                {error}
              </p>
            )}
            <div className={styles.dialogActions}>
              <button
                className={styles.ghostButton}
                onClick={close}
                type="button"
              >
                Cancelar
              </button>
              <button className={styles.dangerButton} type="submit">
                Confirmar anulación
              </button>
            </div>
          </form>
        </DemoDialog>
      )}
    </>
  );
}
