import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CarFront,
  ClipboardList,
  FileText,
  Landmark,
  Pencil,
  Printer,
  ReceiptText,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { DEMO_TODAY } from "../model/demo-data";
import { formatFileSize, getDaysInCustody } from "../model/custody";
import type { CustodyVehicle } from "../model/types";
import { CustodyActions } from "./custody-actions";
import { CustodyPrintAct } from "./custody-print-act";
import { StatusBadge } from "./status-badge";
import baseStyles from "./custody-workspace.module.css";
import detailStyles from "./vehicle-detail.module.css";

const styles = { ...baseStyles, ...detailStyles };

type VehicleDetailProps = {
  vehicle: CustodyVehicle;
  onBack: () => void;
  onEdit: () => void;
  onUpdate: (vehicle: CustodyVehicle) => void;
};

function formatDate(value: string) {
  if (!value) return "No registrado";
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function DataItem({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || "No registrado"}</dd>
    </div>
  );
}

export function VehicleDetail({
  vehicle,
  onBack,
  onEdit,
  onUpdate,
}: VehicleDetailProps) {
  const days = getDaysInCustody(vehicle.entryDate, DEMO_TODAY);
  const critical = vehicle.status === "Ingresado" && days >= 30;

  return (
    <>
      <section
        className={styles.viewStack}
        aria-labelledby="vehicle-detail-title"
      >
        <div className={styles.detailToolbar}>
          <button className={styles.ghostButton} onClick={onBack} type="button">
            <ArrowLeft aria-hidden="true" size={17} /> Volver al listado
          </button>
          <div>
            <button
              className={styles.secondaryButton}
              onClick={onEdit}
              type="button"
            >
              <Pencil aria-hidden="true" size={17} /> Editar ficha
            </button>
            <button
              className={styles.secondaryButton}
              onClick={() => window.print()}
              type="button"
            >
              <Printer aria-hidden="true" size={17} /> Imprimir acta A4
            </button>
          </div>
        </div>

        <header className={styles.recordHero}>
          <div className={styles.vehicleMonogram} aria-hidden="true">
            <CarFront size={29} />
          </div>
          <div>
            <p className={styles.overline}>
              Expediente demostrativo · {vehicle.id}
            </p>
            <h2 id="vehicle-detail-title" tabIndex={-1}>
              {vehicle.brand} {vehicle.model}
            </h2>
            <div className={styles.heroMeta}>
              <span className={styles.plate}>{vehicle.plate}</span>
              <StatusBadge status={vehicle.status} />
            </div>
          </div>
          <dl>
            <div>
              <dt>Ingreso</dt>
              <dd>{formatDate(vehicle.entryDate)}</dd>
            </div>
            <div>
              <dt>Permanencia</dt>
              <dd>{days} días</dd>
            </div>
          </dl>
        </header>

        {critical && (
          <aside className={styles.alertPanel}>
            <AlertTriangle aria-hidden="true" size={20} />
            <div>
              <strong>Revisión de plazo requerida</strong>
              <p>
                Supera 30 días según la regla demostrativa. No implica aptitud
                legal automática.
              </p>
            </div>
          </aside>
        )}
        {vehicle.isAnnulled && (
          <aside className={styles.annulmentPanel}>
            <strong>Registro conservado como anulado</strong>
            <p>
              {vehicle.annulmentReason} · {formatDate(vehicle.annulledAt)}
            </p>
          </aside>
        )}

        <div className={styles.detailGrid}>
          <article className={styles.detailCard}>
            <div className={styles.detailCardTitle}>
              <CarFront aria-hidden="true" size={18} />
              <h3>Vehículo</h3>
            </div>
            <dl className={styles.dataList}>
              <DataItem label="Patente" value={vehicle.plate} />
              <DataItem
                label="Marca y modelo"
                value={`${vehicle.brand} ${vehicle.model}`}
              />
              <DataItem label="Año" value={vehicle.year} />
              <DataItem label="Tipo" value={vehicle.vehicleType} />
              <DataItem label="Color" value={vehicle.color} />
            </dl>
          </article>
          <article className={styles.detailCard}>
            <div className={styles.detailCardTitle}>
              <Landmark aria-hidden="true" size={18} />
              <h3>Custodia</h3>
            </div>
            <dl className={styles.dataList}>
              <DataItem label="Entidad" value={vehicle.entity} />
              <DataItem label="Traslado" value={vehicle.transferMethod} />
              <DataItem label="Acta" value={vehicle.actNumber} />
              <DataItem label="Infracción" value={vehicle.infractionNumber} />
            </dl>
          </article>
          <article className={styles.detailCard}>
            <div className={styles.detailCardTitle}>
              <ReceiptText aria-hidden="true" size={18} />
              <h3>Pago y entrega</h3>
            </div>
            <dl className={styles.dataList}>
              <DataItem
                label="Pago ficticio"
                value={vehicle.paymentReference}
              />
              <DataItem
                label="Fecha de pago"
                value={formatDate(vehicle.paymentDate)}
              />
              <DataItem
                label="Fecha de entrega"
                value={formatDate(vehicle.deliveryDate)}
              />
            </dl>
          </article>
          <article className={styles.detailCard}>
            <div className={styles.detailCardTitle}>
              <UserRound aria-hidden="true" size={18} />
              <h3>Propietario ficticio</h3>
            </div>
            <dl className={styles.dataList}>
              <DataItem label="Alias" value={vehicle.ownerAlias} />
              <DataItem
                label="Referencia demo"
                value={vehicle.ownerReference}
              />
            </dl>
            <p className={styles.cardNote}>
              <ShieldCheck aria-hidden="true" size={15} /> Sin datos personales
              reales.
            </p>
          </article>
        </div>

        <article className={styles.narrativeCard}>
          <div>
            <ClipboardList aria-hidden="true" size={19} />
            <h3>Antecedentes e inspección</h3>
          </div>
          <dl>
            <DataItem label="Motivo de retención" value={vehicle.reason} />
            <DataItem
              label="Daños y observaciones"
              value={vehicle.observations}
            />
          </dl>
        </article>

        <article className={styles.narrativeCard}>
          <div>
            <FileText aria-hidden="true" size={19} />
            <h3>Evidencias demostrativas</h3>
          </div>
          {vehicle.attachments.length ? (
            <ul className={styles.evidenceGrid}>
              {vehicle.attachments.map((file) => (
                <li key={file.id}>
                  <FileText aria-hidden="true" size={18} />
                  <span>
                    <strong>{file.name}</strong>
                    <small>
                      {file.mimeType} · {formatFileSize(file.size)}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.emptyCopy}>
              Sin archivos. La demo conserva únicamente metadatos de adjuntos,
              nunca su contenido.
            </p>
          )}
        </article>

        <article className={styles.timelineCard}>
          <div className={styles.detailCardTitle}>
            <CalendarDays aria-hidden="true" size={18} />
            <h3>Línea de tiempo</h3>
          </div>
          <ol>
            {[...vehicle.timeline].reverse().map((item) => (
              <li key={item.id}>
                <time dateTime={item.date}>{formatDate(item.date)}</time>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </article>

        <div>
          <CustodyActions vehicle={vehicle} onUpdate={onUpdate} />
        </div>

        <footer className={styles.printFooter}>
          <p>Ficha / acta de demostración · sin validez administrativa</p>
          <p>
            Generada localmente para revisión de experiencia. No fue enviada ni
            persistida.
          </p>
        </footer>
      </section>
      <CustodyPrintAct vehicle={vehicle} />
    </>
  );
}
