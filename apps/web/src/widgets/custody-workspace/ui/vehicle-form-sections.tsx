import {
  BRAND_OPTIONS,
  COLOR_OPTIONS,
  ENTITY_OPTIONS,
  MODELS_BY_BRAND,
  REASON_OPTIONS,
  TRANSFER_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
} from "../model/catalogs";
import type { DraftErrors, VehicleDraft } from "../model/types";
import baseStyles from "./custody-workspace.module.css";
import formStyles from "./vehicle-form.module.css";

const styles = { ...baseStyles, ...formStyles };
export type DraftUpdater = <Key extends keyof VehicleDraft>(
  key: Key,
  value: VehicleDraft[Key],
) => void;
type SectionProps = {
  draft: VehicleDraft;
  errors: DraftErrors;
  update: DraftUpdater;
};

export function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <span className={styles.fieldError} id={id} role="alert">
      {error}
    </span>
  );
}

export function VehicleIdentityFields({ draft, errors, update }: SectionProps) {
  const modelOptions = MODELS_BY_BRAND[draft.brand] ?? [];

  return (
    <fieldset>
      <legend>Identificación del vehículo</legend>
      <div className={styles.formGrid}>
        <label>
          Patente *
          <input
            aria-describedby="plate-help plate-error"
            aria-invalid={Boolean(errors.plate)}
            autoCapitalize="characters"
            autoComplete="off"
            inputMode="text"
            maxLength={8}
            name="plate"
            onChange={(item) =>
              update("plate", item.target.value.toUpperCase())
            }
            placeholder="DEMO99"
            required
            value={draft.plate}
          />
          <small id="plate-help">
            Formato demo: cuatro letras y dos números.
          </small>
          <FieldError id="plate-error" error={errors.plate} />
        </label>
        <label>
          Marca *
          <select
            aria-describedby="brand-error"
            aria-invalid={Boolean(errors.brand)}
            name="brand"
            onChange={(item) => {
              update("brand", item.target.value);
              update("model", "");
            }}
            required
            value={draft.brand}
          >
            <option value="">Seleccione una marca</option>
            {BRAND_OPTIONS.map((brand) => (
              <option key={brand}>{brand}</option>
            ))}
          </select>
          <FieldError id="brand-error" error={errors.brand} />
        </label>
        <label>
          Modelo *
          <select
            aria-describedby="model-error"
            aria-invalid={Boolean(errors.model)}
            disabled={!draft.brand}
            name="model"
            onChange={(item) => update("model", item.target.value)}
            required
            value={draft.model}
          >
            <option value="">
              {draft.brand
                ? "Seleccione un modelo"
                : "Seleccione primero la marca"}
            </option>
            {modelOptions.map((model) => (
              <option key={model}>{model}</option>
            ))}
          </select>
          <FieldError id="model-error" error={errors.model} />
        </label>
        <label>
          Año *
          <input
            aria-describedby="year-error"
            aria-invalid={Boolean(errors.year)}
            inputMode="numeric"
            max="2027"
            min="1900"
            name="year"
            onChange={(item) => update("year", Number(item.target.value))}
            required
            type="number"
            value={draft.year}
          />
          <FieldError id="year-error" error={errors.year} />
        </label>
        <label>
          Tipo de vehículo *
          <select
            name="vehicleType"
            onChange={(item) => update("vehicleType", item.target.value)}
            required
            value={draft.vehicleType}
          >
            {VEHICLE_TYPE_OPTIONS.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </label>
        <label>
          Color descriptivo
          <select
            name="color"
            onChange={(item) => update("color", item.target.value)}
            value={draft.color}
          >
            <option value="">Seleccione un color</option>
            {COLOR_OPTIONS.map((color) => (
              <option key={color}>{color}</option>
            ))}
          </select>
        </label>
      </div>
    </fieldset>
  );
}

export function CustodyLegalFields({ draft, errors, update }: SectionProps) {
  return (
    <fieldset>
      <legend>Custodia y antecedente legal</legend>
      <div className={styles.formGrid}>
        <label>
          Fecha de ingreso *
          <input
            aria-describedby="entryDate-error"
            aria-invalid={Boolean(errors.entryDate)}
            max="2026-07-20"
            name="entryDate"
            onChange={(item) => update("entryDate", item.target.value)}
            required
            type="date"
            value={draft.entryDate}
          />
          <FieldError id="entryDate-error" error={errors.entryDate} />
        </label>
        <label>
          Entidad solicitante *
          <select
            name="entity"
            onChange={(item) => update("entity", item.target.value)}
            required
            value={draft.entity}
          >
            {ENTITY_OPTIONS.map((entity) => (
              <option key={entity}>{entity}</option>
            ))}
          </select>
        </label>
        <label>
          Método de traslado *
          <select
            name="transferMethod"
            onChange={(item) => update("transferMethod", item.target.value)}
            required
            value={draft.transferMethod}
          >
            {TRANSFER_OPTIONS.map((method) => (
              <option key={method}>{method}</option>
            ))}
          </select>
        </label>
        <label>
          Número de acta *
          <input
            aria-describedby="actNumber-error"
            aria-invalid={Boolean(errors.actNumber)}
            autoComplete="off"
            maxLength={60}
            name="actNumber"
            onChange={(item) => update("actNumber", item.target.value)}
            placeholder="ACT-DEMO-999"
            required
            value={draft.actNumber}
          />
          <FieldError id="actNumber-error" error={errors.actNumber} />
        </label>
        <label>
          Número de infracción
          <input
            autoComplete="off"
            maxLength={120}
            name="infractionNumber"
            onChange={(item) => update("infractionNumber", item.target.value)}
            placeholder="INF-DEMO-999"
            value={draft.infractionNumber}
          />
        </label>
        <label>
          Estado
          <input name="status" readOnly value={draft.status} />
          <small>Se modifica sólo mediante acciones validadas.</small>
        </label>
        <label className={styles.fullField}>
          Catálogo de motivo
          <select
            name="reasonCatalog"
            onChange={(item) => {
              if (item.target.value) update("reason", item.target.value);
            }}
            value={
              REASON_OPTIONS.includes(
                draft.reason as (typeof REASON_OPTIONS)[number],
              )
                ? draft.reason
                : ""
            }
          >
            <option value="">Seleccionar o detallar manualmente</option>
            {REASON_OPTIONS.map((reason) => (
              <option key={reason}>{reason}</option>
            ))}
          </select>
        </label>
        <label className={styles.fullField}>
          Motivo de retención *
          <textarea
            aria-describedby="reason-error"
            aria-invalid={Boolean(errors.reason)}
            maxLength={2000}
            name="reason"
            onChange={(item) => update("reason", item.target.value)}
            required
            rows={3}
            value={draft.reason}
          />
          <FieldError id="reason-error" error={errors.reason} />
        </label>
      </div>
    </fieldset>
  );
}

export function OwnerPaymentFields({ draft, errors, update }: SectionProps) {
  return (
    <fieldset>
      <legend>Propietario, pago y entrega</legend>
      <p className={styles.fieldsetNote}>
        Opcional. Usa alias y referencias inequívocamente ficticias; nunca
        nombres ni RUN reales.
      </p>
      <div className={styles.formGrid}>
        <label>
          Alias de propietario ficticio
          <input
            autoComplete="off"
            maxLength={120}
            name="ownerAlias"
            onChange={(item) => update("ownerAlias", item.target.value)}
            placeholder="Titular ficticio E"
            value={draft.ownerAlias}
          />
        </label>
        <label>
          Referencia ficticia
          <input
            autoComplete="off"
            maxLength={60}
            name="ownerReference"
            onChange={(item) => update("ownerReference", item.target.value)}
            placeholder="REF-DEMO-E"
            value={draft.ownerReference}
          />
        </label>
        <label>
          Referencia de pago ficticia
          <input
            autoComplete="off"
            name="paymentReference"
            readOnly
            value={draft.paymentReference}
          />
          <small>Se registra desde una acción confirmada en el detalle.</small>
        </label>
        <label>
          Fecha de pago ficticia
          <input
            aria-describedby="paymentDate-error"
            aria-invalid={Boolean(errors.paymentDate)}
            name="paymentDate"
            readOnly
            type="date"
            value={draft.paymentDate}
          />
          <FieldError id="paymentDate-error" error={errors.paymentDate} />
        </label>
        <label>
          Fecha de entrega
          <input
            name="deliveryDate"
            readOnly
            type="date"
            value={draft.deliveryDate}
          />
          <small>Se completa desde una transición confirmada.</small>
        </label>
      </div>
    </fieldset>
  );
}
