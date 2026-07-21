"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DEMO_TODAY } from "../model/demo-data";
import { formatFileSize, getDaysInCustody } from "../model/custody";
import type { CustodyVehicle } from "../model/types";
import styles from "./custody-print-act.module.css";

function display(value: string | number) {
  return value || "Sin registro";
}

function PrintField({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className={styles.printField}>
      <dt>{label}</dt>
      <dd>{display(value)}</dd>
    </div>
  );
}

export function CustodyPrintAct({ vehicle }: { vehicle: CustodyVehicle }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  if (!mounted) return null;

  return createPortal(
    <article
      aria-label="Acta A4 demostrativa de custodia"
      className={styles.printAct}
      id="custody-print-act"
    >
      <header className={styles.printHeader}>
        <div>
          <strong>Ilustre Municipalidad de Iquique</strong>
          <span>Dirección de Tránsito y Transporte Público</span>
          <small>Departamento de Custodia de Vehículos</small>
        </div>
        <div>
          <strong>Acta de ingreso y control</strong>
          <span>{vehicle.id}</span>
        </div>
      </header>

      <div className={styles.printDemoStamp}>
        DEMOSTRACIÓN · SIN VALIDEZ ADMINISTRATIVA · SIN DATOS PERSONALES REALES
      </div>

      <section className={styles.printSection}>
        <h2>1. Identificación del expediente</h2>
        <dl className={styles.printGridFour}>
          <PrintField label="ID de custodia" value={vehicle.id} />
          <PrintField label="N.º acta" value={vehicle.actNumber} />
          <PrintField label="N.º infracción" value={vehicle.infractionNumber} />
          <PrintField label="Fecha de ingreso" value={vehicle.entryDate} />
        </dl>
      </section>

      <section className={styles.printSection}>
        <h2>2. Características del vehículo</h2>
        <dl className={styles.printGridThree}>
          <PrintField label="Patente ficticia" value={vehicle.plate} />
          <PrintField label="Marca" value={vehicle.brand} />
          <PrintField label="Modelo" value={vehicle.model} />
          <PrintField label="Año" value={vehicle.year} />
          <PrintField label="Tipo" value={vehicle.vehicleType} />
          <PrintField label="Color" value={vehicle.color} />
        </dl>
      </section>

      <section className={styles.printSection}>
        <h2>3. Ingreso y custodia</h2>
        <dl className={styles.printGridThree}>
          <PrintField label="Entidad solicitante" value={vehicle.entity} />
          <PrintField
            label="Método de traslado"
            value={vehicle.transferMethod}
          />
          <PrintField label="Estado actual" value={vehicle.status} />
          <PrintField
            label="Permanencia al corte demo"
            value={`${getDaysInCustody(vehicle.entryDate, DEMO_TODAY)} días`}
          />
          <PrintField
            label="Registro anulado"
            value={vehicle.isAnnulled ? "Sí" : "No"}
          />
          <PrintField label="Fecha de anulación" value={vehicle.annulledAt} />
        </dl>
        <dl className={styles.printNarrative}>
          <PrintField label="Motivo de retención" value={vehicle.reason} />
          <PrintField
            label="Inspección y observaciones"
            value={vehicle.observations}
          />
          {vehicle.isAnnulled && (
            <PrintField
              label="Motivo de anulación"
              value={vehicle.annulmentReason}
            />
          )}
        </dl>
      </section>

      <section className={styles.printSection}>
        <h2>4. Pago, entrega y titular ficticio</h2>
        <dl className={styles.printGridThree}>
          <PrintField label="Alias ficticio" value={vehicle.ownerAlias} />
          <PrintField label="Referencia demo" value={vehicle.ownerReference} />
          <PrintField
            label="Comprobante demo"
            value={vehicle.paymentReference}
          />
          <PrintField label="Fecha de pago" value={vehicle.paymentDate} />
          <PrintField label="Fecha de entrega" value={vehicle.deliveryDate} />
          <PrintField
            label="Evidencias indexadas"
            value={vehicle.attachments.length}
          />
        </dl>
      </section>

      <section className={styles.printSection}>
        <h2>5. Evidencia digital (sólo metadatos)</h2>
        {vehicle.attachments.length ? (
          <ul className={styles.printFiles}>
            {vehicle.attachments.map((file) => (
              <li key={file.id}>
                {file.name} · {file.mimeType} · {formatFileSize(file.size)}
              </li>
            ))}
          </ul>
        ) : (
          <p>Sin archivos indexados en esta demostración.</p>
        )}
      </section>

      <p className={styles.printDeclaration}>
        Documento generado localmente para validar la experiencia de usuario. No
        acredita actuaciones, pagos, entregas ni decisiones administrativas.
      </p>

      <section className={styles.signatureGrid} aria-label="Bloques de firma">
        <div>
          <span>Inspector / ministro de fe</span>
          <small>Firma y timbre</small>
        </div>
        <div>
          <span>Encargado de custodia</span>
          <small>Firma y timbre</small>
        </div>
        <div>
          <span>Titular ficticio</span>
          <small>Recibo conforme</small>
        </div>
      </section>

      <footer className={styles.printActFooter}>
        <span>Corte demostrativo: 20-07-2026</span>
        <span>{vehicle.id} · datos ficticios · sin persistencia</span>
      </footer>
    </article>,
    document.body,
  );
}
