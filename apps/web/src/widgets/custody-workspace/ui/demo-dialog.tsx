import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import baseStyles from "./custody-workspace.module.css";
import actionStyles from "./custody-actions.module.css";

const styles = { ...baseStyles, ...actionStyles };

export function DemoDialog({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = `dialog-${title.toLocaleLowerCase("es").replace(/[^a-z]+/g, "-")}`;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, []);

  return (
    <dialog
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(item) => {
        item.preventDefault();
        onClose();
      }}
      ref={dialogRef}
    >
      <div className={styles.dialogHeader}>
        <div>
          <p className={styles.overline}>Confirmación demostrativa</p>
          <h2 id={titleId}>{title}</h2>
        </div>
        <button
          aria-label="Cerrar diálogo"
          onClick={onClose}
          ref={closeRef}
          type="button"
        >
          <X aria-hidden="true" size={19} />
        </button>
      </div>
      <p>{description}</p>
      {children}
    </dialog>
  );
}
