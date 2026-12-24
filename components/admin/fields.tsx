"use client";

import { Check, Plus, Search, X } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useId, useState } from "react";
import { cn, Field, inputClass, labelClass, textareaClass } from "./ui";

type Common = { label: string; hint?: ReactNode; error?: string; className?: string };

export function TextField({ label, hint, error, className, value, onChange, ...rest }: Common & { value: string; onChange: (value: string) => void } & Omit<ComponentProps<"input">, "value" | "onChange" | "className">) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      <input {...rest} className={inputClass} value={value} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function AreaField({ label, hint, error, className, value, onChange, rows = 3, ...rest }: Common & { value: string; onChange: (value: string) => void } & Omit<ComponentProps<"textarea">, "value" | "onChange" | "className">) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      <textarea {...rest} rows={rows} className={textareaClass} value={value} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function SelectField({ label, hint, error, className, value, onChange, options, placeholder, ...rest }: Common & { value: string; onChange: (value: string) => void; options: readonly { key: string; label: string; indent?: boolean }[]; placeholder?: string } & Omit<ComponentProps<"select">, "value" | "onChange" | "className">) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      <select {...rest} className={inputClass} value={value} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value)}>
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.indent ? `\u2003${o.label}` : o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

type NumberProps = { value: number | null; onChange: (value: number | null) => void; prefix?: string; suffix?: string; decimals?: boolean; negative?: boolean; invalid?: boolean; className?: string } & Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "className" | "type" | "prefix"
>;

function parseNumber(text: string) {
  const n = Number(text.replace(/,/g, ""));
  return text.trim() === "" || Number.isNaN(n) ? null : n;
}

/** A text box that only accepts numbers. Unlike type="number" it never changes when you scroll. */
export function NumberInput({ value, onChange, prefix, suffix, decimals, negative, invalid, className, ...rest }: NumberProps) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const shown = parseNumber(text) === value ? text : value === null ? "" : String(value);
  return (
    <span className={cn("relative block min-w-0", className)}>
      {prefix ? <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-sm text-muted">{prefix}</span> : null}
      <input
        {...rest}
        type="text"
        inputMode={negative ? "text" : decimals ? "decimal" : "numeric"}
        autoComplete="off"
        aria-invalid={invalid || undefined}
        className={cn(inputClass, "tabular-nums", prefix && "pl-7", suffix && "pr-9")}
        value={shown}
        onChange={(e) => {
          const next = e.target.value.replace(decimals ? /[^\d.-]/g : /[^\d-]/g, "").replace(negative ? /(?!^)-/g : /-/g, "");
          setText(next);
          onChange(parseNumber(next));
        }}
      />
      {suffix ? <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted">{suffix}</span> : null}
    </span>
  );
}

export function NumberField({ label, hint, error, className, ...rest }: Common & NumberProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      <NumberInput {...rest} invalid={Boolean(error)} />
    </Field>
  );
}

export function Switch({ checked, onChange, label, detail, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; detail?: string; disabled?: boolean }) {
  return (
    <label className={cn("flex cursor-pointer items-start justify-between gap-4", disabled && "cursor-not-allowed opacity-60")}>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {detail ? <span className="block text-xs text-muted">{detail}</span> : null}
      </span>
      <span className="relative mt-0.5 inline-flex h-6 w-10 shrink-0">
        <input type="checkbox" role="switch" className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="absolute inset-0 rounded-full bg-muted/40 transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
        <span className="absolute top-1 left-1 size-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

export function CheckBox({ checked, onChange, label, hideLabel }: { checked: boolean; onChange: (checked: boolean) => void; label: string; hideLabel?: boolean }) {
  return (
    <label className={cn("inline-flex min-h-6 cursor-pointer items-center gap-2 text-sm text-ink pointer-coarse:min-h-10", hideLabel && "min-w-6 justify-center pointer-coarse:min-w-10")}>
      <span className="relative inline-grid size-[18px] shrink-0 place-items-center">
        <input type="checkbox" className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-[5px] border border-muted/60 bg-card checked:border-accent checked:bg-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <Check size={13} strokeWidth={3} className="pointer-events-none relative text-on-accent opacity-0 peer-checked:opacity-100" />
      </span>
      <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
    </label>
  );
}

/** One choice from a few, as buttons. */
export function Choice<T extends string>({ label, value, onChange, options, hideLabel }: { label: string; value: T; onChange: (value: T) => void; options: readonly { key: T; label: string }[]; hideLabel?: boolean }) {
  const name = useId();
  return (
    <fieldset className="m-0 grid min-w-0 gap-1.5 border-0 p-0">
      <legend className={cn(labelClass, "mb-1.5", hideLabel && "sr-only")}>{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <label key={o.key} className={cn("inline-flex min-h-10 cursor-pointer items-center rounded-xl border px-3 py-1.5 text-[13px] font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent", value === o.key ? "border-accent bg-accent-soft text-accent-deep" : "border-line text-steel hover:bg-band")}>
            <input type="radio" name={name} className="sr-only" checked={value === o.key} onChange={() => onChange(o.key)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A list of short words, added with Enter or a comma, or picked from suggestions. */
export function TagsField({ label, hint, error, value, onChange, suggestions = [], placeholder, className }: Common & { value: string[]; onChange: (value: string[]) => void; suggestions?: string[]; placeholder?: string }) {
  const [text, setText] = useState("");
  const id = useId();
  const add = (raw: string) => {
    const next = raw.split(",").map((t) => t.trim()).filter((t) => t && !value.some((v) => v.toLowerCase() === t.toLowerCase()));
    if (next.length) onChange([...value, ...next]);
    setText("");
  };
  const open = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase())).slice(0, 14);
  return (
    <div className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className={cn("flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl border bg-card px-2 py-1.5 pointer-coarse:py-0 focus-within:border-accent", error ? "border-danger" : "border-line")}>
        {value.map((tag) => (
          <span key={tag} className="inline-flex min-w-0 items-center gap-1 wrap-anywhere rounded-lg bg-band pr-0.5 pl-2.5 text-[13px] text-ink">
            {tag}
            <button type="button" onClick={() => onChange(value.filter((v) => v !== tag))} aria-label={`Remove ${tag}`} className="grid size-7 shrink-0 place-items-center rounded text-muted hover:text-danger pointer-coarse:size-10">
              <X size={12} />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          placeholder={value.length ? "" : placeholder}
          className="h-7 min-w-24 flex-1 pointer-coarse:h-10 bg-transparent px-1 text-base text-ink outline-none placeholder:text-muted sm:text-sm"
          onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(text);
            } else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => text.trim() && add(text)}
        />
      </div>
      {open.length ? (
        <div className="flex flex-wrap gap-1">
          {open.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="inline-flex items-center gap-1 min-h-7 rounded-lg border border-dashed border-line px-2.5 text-xs pointer-coarse:min-h-10 text-steel hover:border-accent hover:text-accent">
              <Plus size={11} /> {s}
            </button>
          ))}
        </div>
      ) : null}
      {error ? <span className="text-xs text-danger">{error}</span> : hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, ...rest }: { value: string; onChange: (value: string) => void } & Omit<ComponentProps<"input">, "value" | "onChange">) {
  return (
    <span className="relative block min-w-0 flex-1">
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input {...rest} type="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} className={cn(inputClass, "pl-9 [&::-webkit-search-cancel-button]:hidden")} />
      {value ? (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="absolute top-1/2 right-0 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink">
          <X size={14} />
        </button>
      ) : null}
    </span>
  );
}

/** Asks before leaving the site or closing the tab with changes that aren't saved. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
