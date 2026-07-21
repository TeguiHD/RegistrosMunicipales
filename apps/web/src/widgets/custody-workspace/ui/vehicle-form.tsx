import { FileText, Save, ShieldAlert, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { normalizePlate, validateVehicleDraft } from "../model/custody";
import type { DraftErrors, VehicleDraft } from "../model/types";
import baseStyles from "./custody-workspace.module.css";
import formStyles from "./vehicle-form.module.css";
import { VehicleEvidenceFields } from "./vehicle-evidence-fields";
import {
  CustodyLegalFields,
  OwnerPaymentFields,
  VehicleIdentityFields,
} from "./vehicle-form-sections";

const styles = { ...baseStyles, ...formStyles };
const MAX_FILES = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_FILES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

type VehicleFormProps = {
  initialDraft: VehicleDraft;
  mode: "create" | "edit";
  reservedPlates: string[];
  onCancel: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onSave: (draft: VehicleDraft) => void;
};

export function VehicleForm({
  initialDraft,
  mode,
  reservedPlates,
  onCancel,
  onDirtyChange,
  onSave,
}: VehicleFormProps) {
  const [draft, setDraft] = useState<VehicleDraft>(() => ({
    ...initialDraft,
    attachments: [...initialDraft.attachments],
  }));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [uploadError, setUploadError] = useState("");

  const update = <Key extends keyof VehicleDraft>(
    key: Key,
    value: VehicleDraft[Key],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    onDirtyChange(true);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateVehicleDraft(draft);
    if (reservedPlates.includes(normalizePlate(draft.plate)))
      nextErrors.plate = "La patente ya existe en esta demostración.";
    setErrors(nextErrors);
    const firstError = Object.keys(nextErrors)[0];
    if (firstError) {
      const field = event.currentTarget.elements.namedItem(firstError);
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    onSave({ ...draft, plate: normalizePlate(draft.plate) });
    onDirtyChange(false);
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    const messages: string[] = [];
    const slots = Math.max(0, MAX_FILES - draft.attachments.length);
    const accepted = Array.from(files)
      .slice(0, slots)
      .flatMap((file, index) => {
        if (!ALLOWED_FILES.has(file.type)) {
          messages.push(`${file.name}: formato no permitido.`);
          return [];
        }
        if (file.size > MAX_FILE_SIZE) {
          messages.push(`${file.name}: supera 5 MB.`);
          return [];
        }
        return [
          {
            id: `ATT-DEMO-${Date.now()}-${index}`,
            name: file.name,
            mimeType: file.type,
            size: file.size,
          },
        ];
      });
    if (files.length > slots)
      messages.push(`Máximo ${MAX_FILES} archivos por registro.`);
    if (accepted.length)
      update("attachments", [...draft.attachments, ...accepted]);
    setUploadError(messages.join(" "));
  };

  return (
    <section className={styles.viewStack} aria-labelledby="vehicle-form-title">
      <div className={styles.viewHeading}>
        <div>
          <p className={styles.overline}>
            {mode === "create" ? "Alta demostrativa" : "Edición controlada"}
          </p>
          <h2 id="vehicle-form-title" tabIndex={-1}>
            {mode === "create" ? "Nuevo ingreso" : `Editar ${draft.plate}`}
          </h2>
          <p>
            Los campos marcados con * son obligatorios. Usa exclusivamente
            información ficticia.
          </p>
        </div>
      </div>
      <aside className={styles.inlineSafety}>
        <ShieldAlert aria-hidden="true" size={18} />
        <span>
          Esta ficha no se guarda ni se envía. No ingreses nombres, RUN,
          imágenes o documentos reales.
        </span>
      </aside>
      <form className={styles.vehicleForm} noValidate onSubmit={handleSubmit}>
        <VehicleIdentityFields draft={draft} errors={errors} update={update} />
        <CustodyLegalFields draft={draft} errors={errors} update={update} />
        <VehicleEvidenceFields
          draft={draft}
          onFiles={handleFiles}
          update={update}
          uploadError={uploadError}
        />
        <OwnerPaymentFields draft={draft} errors={errors} update={update} />
        <div className={styles.formActions}>
          <button
            className={styles.ghostButton}
            onClick={onCancel}
            type="button"
          >
            <X aria-hidden="true" size={17} /> Cancelar
          </button>
          <button className={styles.primaryButton} type="submit">
            <Save aria-hidden="true" size={17} />{" "}
            {mode === "create" ? "Registrar ingreso" : "Guardar cambios"}
          </button>
        </div>
        <p className={styles.noServerNote}>
          <FileText aria-hidden="true" size={15} /> Operación demo: no se
          enviará al servidor.
        </p>
      </form>
    </section>
  );
}
