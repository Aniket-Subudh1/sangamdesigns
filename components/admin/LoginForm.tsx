"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, useTransition } from "react";
import { signIn } from "@/app/admin/actions/account";
import { handledForm } from "@/lib/form";
import { Spinner } from "./Dialog";
import { buttonClass, cn, Field, inputClass, Notice } from "./ui";

export function LoginForm({ next }: { next?: string }) {
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const submit = (data: FormData) =>
    start(async () => {
      /* Read from the page, which also has what a password manager filled in before it was ready. */
      const result = await signIn({ email: String(data.get("email")), password: String(data.get("password")), next });
      /* A successful sign-in moves to the next page, so there's only ever a failure to show. */
      if (result && !result.ok) setError(result.error);
    });
  return (
    <form className="grid gap-4" {...handledForm(submit)}>
      {error ? (
        <div role="alert">
          <Notice tone="danger">{error}</Notice>
        </div>
      ) : null}
      <Field label="Email">
        <input type="email" name="email" autoComplete="username" required autoFocus className={inputClass} />
      </Field>
      <Field label="Password">
        <span className="relative block">
          <input type={show ? "text" : "password"} name="password" autoComplete="current-password" required className={cn(inputClass, "pr-11")} />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0.5 grid w-10 place-items-center text-muted hover:text-ink">
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </span>
      </Field>
      <button type="submit" disabled={pending} className={buttonClass()}>
        {pending ? <Spinner /> : null} Sign in
      </button>
    </form>
  );
}
