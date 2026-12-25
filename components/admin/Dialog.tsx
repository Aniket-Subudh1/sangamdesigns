"use client";

import { LoaderCircle, X } from "lucide-react";
import { type CSSProperties, type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { buttonClass, cn } from "./ui";

/**
 * Built on the browser's own dialog, so focus, Escape and screen readers work
 * as expected. Escape, the X or a click outside asks first when something has
 * been typed; a Cancel button in the footer closes straight away.
 */
export function Dialog({
  open,
  onClose,
  title,
  detail,
  children,
  footer,
  width = 520,
  top,
  hideTitle,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  detail?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  top?: boolean;
  hideTitle?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const touched = useRef(false);
  const pressedOutside = useRef(false);
  const [asking, setAsking] = useState(false);
  const before = useRef<Element | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      touched.current = false;
      before.current = document.activeElement;
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);
  /* The browser gives focus back when a dialog closes, but not when it's taken off the page while open. */
  useEffect(
    () => () => {
      if (before.current instanceof HTMLElement && document.activeElement === document.body) before.current.focus({ preventScroll: true });
    },
    [],
  );

  const leave = () => {
    if (touched.current) return setAsking(true);
    onClose();
  };
  const discard = () => {
    touched.current = false;
    setAsking(false);
    onClose();
  };
  const onClick = (e: MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    /* Letting go outside after selecting text inside isn't a click outside. */
    if (target === e.currentTarget && pressedOutside.current) leave();
    /* Choices made with buttons, such as removing a tag, count as changes too. */
    if (target.closest("form button")) touched.current = true;
  };

  return (
    <dialog
      ref={ref}
      className="admin-dialog"
      data-top={top || undefined}
      style={{ "--dialog-width": `${width}px` } as CSSProperties}
      aria-label={title}
      onClose={onClose}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        leave();
      }}
      onInput={(e) => {
        if ((e.target as HTMLInputElement).type !== "search") touched.current = true;
        setAsking(false);
      }}
      onPointerDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget;
      }}
      onClick={onClick}
    >
      {open ? (
        <>
          {hideTitle ? null : (
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <h2 className="m-0 text-base font-semibold text-ink">{title}</h2>
                {detail ? <p className="m-0 mt-0.5 text-[13px] text-muted">{detail}</p> : null}
              </div>
              <button type="button" onClick={leave} aria-label="Close" className={cn(buttonClass("ghost", "icon"), "-mt-1 -mr-2")}>
                <X size={18} />
              </button>
            </div>
          )}
          <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", !hideTitle && "p-5")}>{children}</div>
          {asking ? (
            <div role="alert" className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-warning-tint px-5 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] sm:pb-3">
              <span className="mr-auto text-sm font-medium text-warning">This isn&apos;t saved yet.</span>
              <button type="button" className={buttonClass("secondary")} onClick={discard}>
                Close without saving
              </button>
              <button type="button" className={buttonClass()} onClick={() => setAsking(false)} autoFocus>
                Keep editing
              </button>
            </div>
          ) : footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] sm:pb-3">{footer}</div> : null}
        </>
      ) : null}
    </dialog>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <LoaderCircle size={size} className="animate-spin" aria-hidden />;
}

/** A button that asks before doing something that's hard to undo. */
export function ConfirmButton({
  title,
  detail,
  confirmLabel,
  onConfirm,
  pending,
  danger = true,
  className,
  children,
  "aria-label": ariaLabel,
}: {
  title: string;
  detail: ReactNode;
  confirmLabel: string;
  onConfirm: (close: () => void) => void;
  pending?: boolean;
  danger?: boolean;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className ?? buttonClass(danger ? "danger" : "secondary", "sm")} onClick={() => setOpen(true)} aria-label={ariaLabel}>
        {children}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        width={420}
        footer={
          <>
            <button type="button" className={buttonClass("secondary")} onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" className={buttonClass(danger ? "danger" : "primary")} disabled={pending} onClick={() => onConfirm(() => setOpen(false))}>
              {pending ? <Spinner /> : null} {confirmLabel}
            </button>
          </>
        }
      >
        <div className="text-sm leading-relaxed text-steel">{detail}</div>
      </Dialog>
    </>
  );
}
