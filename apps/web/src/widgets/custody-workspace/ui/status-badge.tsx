import {
  CircleCheck,
  CircleDashed,
  CreditCard,
  Gavel,
  Hammer,
  Landmark,
} from "lucide-react";
import type { CustodyStatus } from "../model/types";
import styles from "./status-badge.module.css";

const iconByStatus = {
  Ingresado: CircleDashed,
  "Apto para remate": Gavel,
  Subasta: Landmark,
  Rematado: Hammer,
  Entregado: CircleCheck,
  "Devolución de placa": CreditCard,
} satisfies Record<CustodyStatus, typeof CircleDashed>;

export function StatusBadge({ status }: { status: CustodyStatus }) {
  const Icon = iconByStatus[status];
  const className = {
    Ingresado: styles.statusEntered,
    "Apto para remate": styles.statusAuction,
    Subasta: styles.statusInAuction,
    Rematado: styles.statusAuctioned,
    Entregado: styles.statusDelivered,
    "Devolución de placa": styles.statusPlateReturned,
  }[status];

  return (
    <span className={`${styles.statusBadge} ${className}`}>
      <Icon aria-hidden="true" size={14} />
      {status}
    </span>
  );
}
