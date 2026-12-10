import { useEffect, useId, useRef } from 'react';

/** A modal question with two answers; focus starts on the safe one. */
export function ConfirmDialog({
  title,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  readonly title: string;
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancel.current?.focus();
  }, []);
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      <button type="button" ref={cancel} onClick={onCancel}>
        {cancelLabel}
      </button>
      <button type="button" onClick={onConfirm}>
        {confirmLabel}
      </button>
    </div>
  );
}

/** "Discard unsaved changes?" with Stay and Discard. */
// @spec FORM-GUARD-001, FORM-GUARD-004
export function DiscardChangesDialog({
  onStay,
  onDiscard,
}: {
  readonly onStay: () => void;
  readonly onDiscard: () => void;
}) {
  return (
    <ConfirmDialog
      title="Discard unsaved changes?"
      cancelLabel="Stay"
      confirmLabel="Discard"
      onCancel={onStay}
      onConfirm={onDiscard}
    />
  );
}
