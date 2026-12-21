'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
const dialogStack: HTMLDivElement[] = [];
let bodyOverflow = '';

/**
 * Minimal accessible modal: role="dialog" + aria-modal, initial focus on the first focusable
 * element, Escape closes when `onClose` is given. Backdrop clicks do not close by default —
 * destructive or blocking flows decide that explicitly.
 */
export function Dialog({
  open,
  title,
  description,
  children,
  onClose,
  labelledBy,
}: {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  /** When provided, Escape closes the dialog. Omit for blocking flows. */
  onClose?: () => void;
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || !ref.current) return;
    const root = ref.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialogStack.length) {
      bodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    dialogStack.push(root);
    const focusable = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
        ) ?? [],
      ).filter((element) => !element.closest('[hidden]'));
    (focusable()[0] ?? ref.current)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (dialogStack.at(-1) !== root) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close.current?.();
      }
      if (event.key === 'Tab') {
        const items = focusable();
        const first = items[0];
        const last = items.at(-1);
        if (!first) {
          event.preventDefault();
          return;
        }
        if (
          event.shiftKey &&
          (document.activeElement === first || !ref.current?.contains(document.activeElement))
        ) {
          event.preventDefault();
          last?.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last || !ref.current?.contains(document.activeElement))
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      const wasTop = dialogStack.at(-1) === root;
      const index = dialogStack.indexOf(root);
      if (index >= 0) dialogStack.splice(index, 1);
      if (!dialogStack.length) document.body.style.overflow = bodyOverflow;
      if (wasTop) {
        if (previous?.isConnected) previous.focus();
        else dialogStack.at(-1)?.focus();
      }
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="ui-dialog-backdrop" role="presentation">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? titleId}
        aria-describedby={description ? `${titleId}-description` : undefined}
        tabIndex={-1}
        className="ui-dialog"
      >
        <h2 id={labelledBy ?? titleId} className="ui-dialog-title">
          {title}
        </h2>
        {description && (
          <p id={`${titleId}-description`} className="ui-dialog-description">
            {description}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
