"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, useTransition } from "react";
import { signIn } from "@/app/admin/actions/account";
import { Spinner } from "./Dialog";
import { buttonClass, cn, Field, inputClass, Notice } from "./ui";

export function LoginForm({ next }: { next?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await signIn({ email, password, next });
          /* A successful sign-in moves to the next page, so there's only ever a failure to show. */
          if (result && !result.ok) setError(result.error);
        });
      }}
    >
      {error ? (
        <div role="alert">
          <Notice tone="danger">{error}</Notice>
        </div>
      ) : null}
      <Field label="Email">
        <input type="email" name="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Password">
        <span className="relative block">
          <input type={show ? "text" : "password"} name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={cn(inputClass, "pr-11")} />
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
