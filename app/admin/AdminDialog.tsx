"use client";

import { FormEvent, ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FormErrorSummary, FormField } from "../components/FormField";
import { useModalOverlay } from "../components/useModalOverlay";
import type { ApiFailure } from "./adminApi";
import { SessionNotice } from "./AdminUi";

type AdminDialogProps = {
  title: string;
  /** One line under the title: what the record is. */
  subtitle?: ReactNode;
  onClose: () => void;
  /** While a request is running the dialog cannot be dismissed. */
  busy?: boolean;
  /** Submitting the dialog; the buttons in `actions` include one of type "submit". */
  onSubmit?: (event: FormEvent) => void;
  /** A form with several fields gets a wider card on a desk screen. */
  wide?: boolean;
  actions: ReactNode;
  children: ReactNode;
};

/*
 * The modal surface of the console: a centred card on a desk screen, a sheet
 * from the bottom edge on a phone. Focus stays inside, Escape and the dimmed
 * area close it, and focus returns to the control that opened it.
 */
export function AdminDialog({
  title,
  subtitle,
  onClose,
  busy,
  onSubmit,
  wide,
  actions,
  children,
}: AdminDialogProps) {
  const surface = useRef<HTMLElement>(null);
  const titleId = useId();
  const close = () => {
    if (!busy) onClose();
  };
  useModalOverlay(surface, close);
  // The first field of the dialog is where the person continues; a dialog
  // without fields starts on its least consequential button.
  useEffect(() => {
    const container = surface.current;
    const target =
      container?.querySelector<HTMLElement>("[data-autofocus]") ??
      container?.querySelector<HTMLElement>(
        ".admin-dialog-body :is(input, select, textarea):not(:disabled)",
      ) ??
      container?.querySelector<HTMLElement>(".admin-dialog-actions button:not(:disabled)");
    target?.focus({ preventScroll: true });
  }, []);

  const content = (
    <>
      <div className="admin-dialog-head">
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <button type="button" className="admin-dialog-close" aria-label="Mbyll dritaren" onClick={close}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
      </div>
      <div className="admin-dialog-body">
        <SessionNotice />
        {children}
      </div>
      <footer className="admin-dialog-actions">{actions}</footer>
    </>
  );

  return createPortal(
    <div className="admin-dialog-backdrop">
      <button
        className="admin-dialog-dismiss"
        type="button"
        tabIndex={-1}
        aria-label="Mbyll dritaren"
        onClick={close}
      />
      <section
        ref={surface}
        className={wide ? "admin-dialog wide" : "admin-dialog"}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy || undefined}
      >
        {onSubmit ? (
          <form onSubmit={onSubmit} noValidate>
            {content}
          </form>
        ) : (
          content
        )}
      </section>
    </div>,
    document.body,
  );
}

export type ReasonRule = {
  label: string;
  hint?: string;
  placeholder?: string;
  minLength: number;
  maxLength: number;
};

type ConfirmDialogProps = {
  title: string;
  subtitle?: ReactNode;
  /** What will happen, in plain sentences. */
  children?: ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  cancelLabel?: string;
  /** A decision that cannot be taken back is shown with the warning accent. */
  danger?: boolean;
  /** Asks for a written reason before the decision can be confirmed. */
  reason?: ReasonRule;
  /** Runs the action. A failure stays in the dialog; anything else closes it. */
  onConfirm: (reason: string) => Promise<ApiFailure | null | void>;
  onClose: () => void;
};

/*
 * Confirmation of a decision, with the written reason when one is required.
 * The dialog stays open while the request runs and when it fails, so what was
 * typed is never lost and the server's answer is read next to the field.
 */
export function ConfirmDialog({
  title,
  subtitle,
  children,
  confirmLabel,
  busyLabel = "Duke ruajtur…",
  cancelLabel = "Anulo",
  danger,
  reason,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ field: boolean; message: string } | null>(null);
  const running = useRef(false);
  const summary = useRef<HTMLDivElement>(null);
  const reasonId = useId();
  const trimmed = text.trim();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (running.current) return;
    if (reason && trimmed.length < reason.minLength) {
      setProblem({
        field: true,
        // The same field holds a reason, an answer or a note, so the message names none of them.
        message: `Shkruaj së paku ${reason.minLength} shenja; tani ka ${trimmed.length}.`,
      });
      document.getElementById(reasonId)?.focus();
      return;
    }
    running.current = true;
    setBusy(true);
    setProblem(null);
    const failure = await onConfirm(trimmed);
    running.current = false;
    setBusy(false);
    if (failure && !failure.ok) {
      const aboutReason = Boolean(reason) && failure.field === "reason";
      setProblem({ field: aboutReason, message: failure.error });
      if (aboutReason) document.getElementById(reasonId)?.focus();
      else window.requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    onClose();
  }

  return (
    <AdminDialog
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      actions={
        <>
          <button type="button" className="admin-button" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="submit"
            className={`admin-button ${danger ? "danger" : "primary"}`}
            disabled={busy}
            data-autofocus={reason || danger ? undefined : ""}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </>
      }
    >
      {children}
      {reason && (
        <FormField
          id={reasonId}
          label={reason.label}
          required
          hint={
            <>
              {reason.hint ? `${reason.hint} ` : ""}
              <span className="admin-counter">
                {trimmed.length} nga {reason.maxLength} shenja
              </span>
            </>
          }
          error={problem?.field ? problem.message : undefined}
        >
          {(control) => (
            <textarea
              {...control}
              rows={4}
              value={text}
              maxLength={reason.maxLength}
              placeholder={reason.placeholder}
              onChange={(event) => {
                setText(event.target.value);
                if (problem?.field) setProblem(null);
              }}
            />
          )}
        </FormField>
      )}
      <FormErrorSummary
        title="Veprimi nuk u krye."
        problems={problem && !problem.field ? [{ message: problem.message }] : []}
        summaryRef={summary}
      />
    </AdminDialog>
  );
}
