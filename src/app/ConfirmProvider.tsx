import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
}

interface ConfirmationRequest extends ConfirmOptions {
  id: number;
  resolve: (confirmed: boolean) => void;
}

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

export function ConfirmProvider({ children }: PropsWithChildren) {
  const [activeConfirmation, setActiveConfirmation] = useState<ConfirmationRequest | null>(null);
  const activeRef = useRef<ConfirmationRequest | null>(null);
  const queueRef = useRef<ConfirmationRequest[]>([]);
  const nextIdRef = useRef(0);

  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    const request = { ...options, id: ++nextIdRef.current, resolve };
    if (activeRef.current) {
      queueRef.current.push(request);
      return;
    }
    activeRef.current = request;
    setActiveConfirmation(request);
  }), []);

  const settle = useCallback((confirmed: boolean) => {
    const current = activeRef.current;
    if (!current) return;
    const next = queueRef.current.shift() ?? null;
    activeRef.current = next;
    setActiveConfirmation(next);
    current.resolve(confirmed);
  }, []);

  useEffect(() => () => {
    activeRef.current?.resolve(false);
    queueRef.current.forEach((request) => request.resolve(false));
    activeRef.current = null;
    queueRef.current = [];
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {activeConfirmation && (
        <ConfirmDialog
          key={activeConfirmation.id}
          confirmation={activeConfirmation}
          onSettle={settle}
        />
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used within ConfirmProvider.");
  return confirm;
}

function ConfirmDialog({
  confirmation,
  onSettle
}: {
  confirmation: ConfirmationRequest;
  onSettle: (confirmed: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const titleId = `confirm-dialog-title-${confirmation.id}`;
  const messageId = `confirm-dialog-message-${confirmation.id}`;

  return (
    <dialog
      ref={dialogRef}
      className="app-confirm-dialog"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={(event) => {
        event.preventDefault();
        onSettle(false);
      }}
    >
      <h2 id={titleId}>{confirmation.title}</h2>
      <p id={messageId}>{confirmation.message}</p>
      <div className="app-confirm-dialog__actions">
        <button className="app-confirm-dialog__cancel" type="button" autoFocus onClick={() => onSettle(false)}>
          {confirmation.cancelLabel ?? "Cancel"}
        </button>
        <button
          className={`app-confirm-dialog__confirm${confirmation.tone === "danger" ? " is-danger" : ""}`}
          type="button"
          onClick={() => onSettle(true)}
        >
          {confirmation.confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
