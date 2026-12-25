"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { findOrder } from "@/app/(store)/actions";
import { TextBox } from "@/components/ui/TextBox";
import { handledForm, textFrom } from "@/lib/form";
import { inkCtaClass } from "@/lib/styles";
import { type Errors, OFFLINE, Problem } from "./parts";

export function FindOrderForm() {
  const router = useRouter();
  const [problem, setProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [finding, start] = useTransition();

  const submit = (data: FormData) => {
    const read = textFrom(data);
    start(async () => {
      const result = await findOrder({ number: read("number"), contact: read("contact") }).catch(() => OFFLINE);
      setProblem(result.ok ? null : result.error);
      setErrors(result.ok ? {} : (result.fields ?? {}));
      if (result.ok) router.push(`/order/${result.data.token}`);
    });
  };

  return (
    <form {...handledForm(submit)} className="grid gap-4">
      <TextBox label="Order number" name="number" required maxLength={30} autoComplete="off" autoCapitalize="characters" placeholder="SD-1024" error={errors.number} />
      <TextBox label="Phone number or email you ordered with" name="contact" required maxLength={200} autoComplete="tel" error={errors.contact} />
      <Problem text={problem} />
      <button type="submit" disabled={finding} className={`${inkCtaClass} h-12 w-full`}>
        {finding ? <LoaderCircle size={15} className="animate-spin" /> : null} {finding ? "Finding your order…" : "Find my order"}
      </button>
    </form>
  );
}
