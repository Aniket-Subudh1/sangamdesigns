import type { ComponentProps, ReactNode } from "react";
import { inputClass } from "@/lib/styles";

type Shared = { label: ReactNode; error?: string; hint?: ReactNode };

function Shell({ label, error, hint, children }: Shared & { children: ReactNode }) {
  return (
    <label className="grid content-start gap-1.5">
      <span className="text-[12px] text-steel">{label}</span>
      {children}
      {error ? <span className="text-[12px] text-rose">{error}</span> : hint ? <span className="text-[12px] leading-[1.5] text-muted">{hint}</span> : null}
    </label>
  );
}

const look = (error?: string) => ({ className: `${inputClass} ${error ? "border-rose!" : ""}`, "aria-invalid": error ? true : undefined });

/** A labelled text field on the shop's forms. */
export function TextBox({ label, error, hint, ...input }: Shared & ComponentProps<"input">) {
  return (
    <Shell {...{ label, error, hint }}>
      <input {...input} {...look(error)} />
    </Shell>
  );
}

export function SelectBox({ label, error, hint, children, ...select }: Shared & ComponentProps<"select">) {
  return (
    <Shell {...{ label, error, hint }}>
      <select {...select} {...look(error)}>{children}</select>
    </Shell>
  );
}

export function AreaBox({ label, error, hint, ...area }: Shared & ComponentProps<"textarea">) {
  const { className, ...rest } = look(error);
  return (
    <Shell {...{ label, error, hint }}>
      <textarea rows={3} maxLength={1000} {...area} {...rest} className={`${className} h-auto resize-y py-3 leading-[1.6]`} />
    </Shell>
  );
}
