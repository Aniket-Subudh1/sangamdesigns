"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/lib/admin/types";

export type Theme = "light" | "dark" | "system";
type Toast = { id: number; tone: "success" | "error"; text: string; href?: string };
type Root = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  notify: (text: string, tone?: Toast["tone"], href?: string) => void;
};
const RootContext = createContext<Root | null>(null);

export function useAdmin() {
  const root = useContext(RootContext);
  if (!root) throw new Error("useAdmin must be used inside AdminRoot");
  return root;
}

/** Sent after every successful save, so the counts in the menu can catch up. */
export const SAVED_EVENT = "sangam-saved";

export function rememberChoice(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/admin; max-age=31536000; samesite=lax`;
}

/** Holds the colour theme and the messages that confirm each action. */
export function AdminRoot({ theme: initial, children }: { theme: Theme; children: ReactNode }) {
  const [theme, setThemeState] = useState(initial);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const notify = useCallback<Root["notify"]>(
    (text, tone = "success", href) => {
      const id = ++nextId.current;
      setToasts((all) => [...all.slice(-2), { id, tone, text, href }]);
      /* Problems stay longer, so there's time to read what to do. */
      window.setTimeout(() => dismiss(id), tone === "error" ? 8000 : 4000);
    },
    [dismiss],
  );
  const value = useMemo<Root>(
    () => ({
      theme,
      setTheme(next) {
        rememberChoice("sangam_theme", next);
        setThemeState(next);
      },
      notify,
    }),
    [theme, notify],
  );

  return (
    <div className="admin" data-theme={theme}>
      <RootContext value={value}>{children}</RootContext>
      {/* A popover sits above open dialogs, which a z-index can't do. */}
      <div aria-live="polite" ref={(node) => { if (node && toasts.length) { if (node.matches(":popover-open")) node.hidePopover(); node.showPopover(); } }} popover="manual" className="fixed inset-x-3 top-auto bottom-24 m-0 w-auto gap-2 overflow-visible border-0 bg-transparent p-0 open:grid sm:right-5 sm:left-auto sm:w-90 md:bottom-5">
        {toasts.map((t) => (
          <div key={t.id} role={t.tone === "error" ? "alert" : "status"} className="flex animate-toast-in items-start gap-2.5 rounded-xl border border-line bg-card px-3.5 py-3 text-sm text-ink shadow-pop">
            {t.tone === "error" ? <CircleAlert size={18} className="mt-px shrink-0 text-danger" /> : <CircleCheck size={18} className="mt-px shrink-0 text-success" />}
            {t.href ? (
              <a href={t.href} className="-my-2.5 min-w-0 flex-1 py-2.5 text-ink underline-offset-2 hover:underline">{t.text}</a>
            ) : (
              <span className="min-w-0 flex-1">{t.text}</span>
            )}
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="-my-2.5 -mr-2 grid size-10 shrink-0 place-items-center text-muted hover:text-ink">
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Runs a server action, shows the result, and hands back any field errors. */
export function useSave() {
  const { notify } = useAdmin();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useCallback(
    <T,>(call: () => Promise<ActionResult<T>>, options: { success?: string | ((data: T) => string); done?: (data: T) => void; failed?: () => void } = {}) => {
      start(async () => {
        let result: ActionResult<T>;
        try {
          result = await call();
        } catch {
          result = { ok: false, error: "Couldn't reach the server. Check your internet and try again." };
        }
        if (!result.ok) {
          setErrors(result.fields ?? {});
          notify(result.error, "error");
          options.failed?.();
          return;
        }
        setErrors({});
        window.dispatchEvent(new Event(SAVED_EVENT));
        if (options.success) notify(typeof options.success === "function" ? options.success(result.data) : options.success);
        options.done?.(result.data);
      });
    },
    [notify],
  );
  return { save, pending, errors };
}
