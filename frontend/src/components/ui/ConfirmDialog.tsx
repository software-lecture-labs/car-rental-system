"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Notice } from "./Notice";
import { buttonClass, type ButtonVariant } from "./button";

export function ConfirmDialog({
  open,
  title,
  confirmLabel,
  pendingLabel,
  tone = "primary",
  pending,
  error,
  confirmDisabled = false,
  onClose,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  confirmLabel: string;
  pendingLabel: string;
  tone?: ButtonVariant;
  pending: boolean;
  error: string | null;
  confirmDisabled?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => {
        if (!pending) onClose();
      }}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100%-2rem))] overflow-y-auto rounded-sm border-2 border-navy bg-paper p-0 text-ink backdrop:bg-navy/50"
    >
      {open ? (
        <div>
          <div className="bg-navy px-4 py-2">
            <h2 id={titleId} className="display-wide text-sm font-bold tracking-[0.12em] text-white! uppercase">
              {title}
            </h2>
          </div>
          <div className="space-y-4 p-5">
            <div className="space-y-3 text-sm">{children}</div>
            {error ? <Notice tone="err" title={error} /> : null}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" className={buttonClass("outline")} onClick={onClose} disabled={pending} autoFocus>
                Vazgeç
              </button>
              <button type="button" className={buttonClass(tone)} onClick={onConfirm} disabled={pending || confirmDisabled}>
                {pending ? pendingLabel : confirmLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
