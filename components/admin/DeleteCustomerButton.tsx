"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { deleteCustomer } from "@/app/admin/actions/people";
import { useSave } from "./AdminRoot";
import { ConfirmButton } from "./Dialog";
import { buttonClass } from "./ui";

export function DeleteCustomerButton({ id, name }: { id: string; name: ReactNode }) {
  const router = useRouter();
  const { save, pending } = useSave();
  return (
    <ConfirmButton title="Delete this customer?" detail={<>{name}&apos;s details will be removed. This can&apos;t be undone.</>} confirmLabel="Delete customer" className={buttonClass("ghost")} pending={pending} onConfirm={(close) => save(() => deleteCustomer(id), { success: "Customer deleted", done: () => router.push("/admin/customers"), failed: close })}>
      <Trash2 size={15} /> Delete
    </ConfirmButton>
  );
}
