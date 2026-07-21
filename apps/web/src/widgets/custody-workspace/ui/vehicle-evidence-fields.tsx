import { Camera, Paperclip, X } from "lucide-react";
import { DAMAGE_OPTIONS } from "../model/catalogs";
import { formatFileSize } from "../model/custody";
import type { VehicleDraft } from "../model/types";
import baseStyles from "./custody-workspace.module.css";
import formStyles from "./vehicle-form.module.css";
import type { DraftUpdater } from "./vehicle-form-sections";

const styles = { ...baseStyles, ...formStyles };

export function VehicleEvidenceFields({
  draft,
  uploadError,
  update,
  onFiles,
}: {
  draft: VehicleDraft;
  uploadError: string;
  update: DraftUpdater;
  onFiles: (files: FileList | null) => void;
}) {
  const addDamage = (damage: string) => {
    if (!damage || draft.observations.includes(damage)) return;
    update(
      "observations",
      draft.observations ? `${draft.observations} | ${damage}` : damage,
    );
  };

  return (
    <fieldset>
      <legend>Daños y evidencia demostrativa</legend>
      <div className={styles.damagePicker}>
        <label>
          Agregar desde catálogo
          <select
            defaultValue=""
            name="damage-catalog"
            onChange={(item) => {
              addDamage(item.target.value);
              item.target.value = "";
            }}
          >
            <option value="">Seleccionar daño</option>
            {DAMAGE_OPTIONS.map((damage) => (
              <option key={damage}>{damage}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Observaciones de inspección
        <textarea
          autoComplete="off"
          maxLength={2000}
          name="observations"
          onChange={(item) => update("observations", item.target.value)}
          rows={4}
          value={draft.observations}
        />
      </label>
      <label className={styles.fileInput}>
        <Camera aria-hidden="true" size={20} />
        <span>
          <strong>Fotos o PDF ficticios</strong>
          <small>
            JPEG, PNG, WebP o PDF · 5 MB c/u · máximo 5. Sólo se conserva
            nombre, tipo y tamaño.
          </small>
        </span>
        <input
          accept="image/jpeg,image/png,image/webp,application/pdf"
          capture="environment"
          multiple
          name="attachments"
          onChange={(item) => {
            onFiles(item.target.files);
            item.target.value = "";
          }}
          type="file"
        />
      </label>
      {uploadError && (
        <p className={styles.fieldError} role="alert">
          {uploadError}
        </p>
      )}
      {draft.attachments.length > 0 && (
        <ul className={styles.attachmentList}>
          {draft.attachments.map((file) => (
            <li key={file.id}>
              <Paperclip aria-hidden="true" size={16} />
              <span>
                <strong>{file.name}</strong>
                <small>
                  {file.mimeType} · {formatFileSize(file.size)}
                </small>
              </span>
              <button
                aria-label={`Quitar ${file.name}`}
                onClick={() =>
                  update(
                    "attachments",
                    draft.attachments.filter((item) => item.id !== file.id),
                  )
                }
                type="button"
              >
                <X aria-hidden="true" size={17} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
