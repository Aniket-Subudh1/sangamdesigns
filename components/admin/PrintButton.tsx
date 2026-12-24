"use client";

import { Printer } from "lucide-react";
import { buttonClass } from "./ui";

export function PrintButton() {
  return (
    <button type="button" className={buttonClass()} onClick={() => window.print()}>
      <Printer size={16} /> Print or save as PDF
    </button>
  );
}
