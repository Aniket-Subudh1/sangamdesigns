"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { outlineCtaClass } from "@/lib/styles";

export function CopyText({ text, label, className = outlineCtaClass }: { text: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt("Copy this:", text);
        }
      }}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />} <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
