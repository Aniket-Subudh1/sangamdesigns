"use client";

import { KeyRound, UserPlus } from "lucide-react";
import { useState } from "react";
import { addStaff, changeStaff, resetStaffPassword } from "@/app/admin/actions/team";
import { type Permission, PERMISSIONS, type Role } from "@/lib/admin/types";
import { formatDateTime } from "@/lib/dates";
import { useSave } from "./AdminRoot";
import { Dialog, Spinner } from "./Dialog";
import { Choice, Switch, TextField } from "./fields";
import { Avatar, buttonClass, Card, Notice, PageHead, Pill } from "./ui";

type Person = { id: string; name: string; email: string; role: Role; permissions: Permission[]; active: boolean; lastLoginAt: Date | null };
type Draft = Omit<Person, "id" | "lastLoginAt"> & { id: string | null };
const blank: Draft = { id: null, name: "", email: "", role: "staff", permissions: ["orders", "stock"], active: true };

function accessText(p: Person) {
  if (p.role === "owner") return "Everything";
  if (!p.permissions.length) return "Nothing yet";
  return PERMISSIONS.filter((x) => p.permissions.includes(x.key)).map((x) => x.label).join(", ");
}

export function StaffManager({ me, people }: { me: string; people: Person[] }) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const [resetting, setResetting] = useState<Person | null>(null);
  return (
    <>
      <PageHead title="Staff" detail="Give each person their own login, and choose what they can open">
        <button type="button" className={buttonClass()} onClick={() => setEditing(blank)}>
          <UserPlus size={16} /> Add person
        </button>
      </PageHead>
      <Card className="overflow-hidden">
        <ul className="m-0 list-none divide-y divide-line p-0">
          {people.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-5">
              <Avatar name={p.name} size={40} />
              <div className="min-w-40 flex-1">
                <p className="m-0 flex items-center gap-2 text-sm font-medium text-ink">
                  <span className="truncate">{p.name}</span> {p.role === "owner" ? <Pill tone="info">Owner</Pill> : null} {p.active ? null : <Pill tone="danger">Turned off</Pill>}
                </p>
                <p className="m-0 truncate text-xs text-muted">{p.email}</p>
                <p className="m-0 mt-0.5 text-xs text-steel">Can open: {accessText(p)}</p>
              </div>
              <span className="text-xs text-muted max-sm:hidden">{p.lastLoginAt ? `Last signed in ${formatDateTime(p.lastLoginAt)}` : "Never signed in"}</span>
              <span className="flex gap-2">
                {p.id !== me ? (
                  <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setResetting(p)}>
                    <KeyRound size={14} /> New password
                  </button>
                ) : null}
                <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setEditing(p)}>
                  Edit
                </button>
              </span>
            </li>
          ))}
        </ul>
      </Card>
      {editing ? <PersonDialog key={editing.id ?? "new"} initial={editing} self={editing.id === me} onClose={() => setEditing(null)} /> : null}
      {resetting ? <PasswordDialog key={resetting.id} person={resetting} onClose={() => setResetting(null)} /> : null}
    </>
  );
}

function PersonDialog({ initial, self, onClose }: { initial: Draft; self: boolean; onClose: () => void }) {
  const [v, setV] = useState(initial);
  const [password, setPassword] = useState("");
  const { save, pending, errors } = useSave();
  const set = (change: Partial<Draft>) => setV((now) => ({ ...now, ...change }));
  const { id } = v;
  return (
    <Dialog
      open
      onClose={onClose}
      title={id ? `Edit ${initial.name}` : "Add person"}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="person" className={buttonClass()} disabled={pending}>
            {pending ? <Spinner /> : null} {id ? "Save" : "Add person"}
          </button>
        </>
      }
    >
      <form
        id="person"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const { name, email, role, permissions, active } = v;
          save(() => (id ? changeStaff({ id, name, role, permissions, active }) : addStaff({ name, email, password, role, permissions })), { success: id ? "Saved" : `${name} can now sign in`, done: onClose });
        }}
      >
        <TextField label="Name" value={v.name} onChange={(name) => set({ name })} error={errors.name} autoComplete="off" required />
        {id ? null : (
          <>
            <TextField label="Email" type="email" value={v.email} onChange={(email) => set({ email })} error={errors.email} autoComplete="off" required />
            <TextField label="First password" value={password} onChange={setPassword} error={errors.password} hint="At least 10 characters. Tell it to them in person; they can change it later." autoComplete="off" required />
          </>
        )}
        {self ? (
          <Notice>This is your own login. Another owner has to change its access.</Notice>
        ) : (
          <>
            <Choice
              label="Type"
              value={v.role}
              onChange={(role) => set({ role })}
              options={[
                { key: "staff", label: "Staff" },
                { key: "owner", label: "Owner" },
              ]}
            />
            {v.role === "owner" ? (
              <Notice tone="warning">Owners can open everything, including money, staff and settings.</Notice>
            ) : (
              <fieldset className="m-0 grid gap-3.5 rounded-xl border border-line p-4">
                <legend className="px-1 text-[13px] font-medium text-steel">Can open</legend>
                {PERMISSIONS.map((p) => (
                  <Switch key={p.key} label={p.label} detail={p.detail} checked={v.permissions.includes(p.key)} onChange={(on) => set({ permissions: on ? [...v.permissions, p.key] : v.permissions.filter((x) => x !== p.key) })} />
                ))}
              </fieldset>
            )}
            {id ? <Switch label="Can sign in" detail="Turning this off signs them out right away" checked={v.active} onChange={(active) => set({ active })} /> : null}
          </>
        )}
      </form>
    </Dialog>
  );
}

function PasswordDialog({ person, onClose }: { person: Person; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const { save, pending, errors } = useSave();
  return (
    <Dialog
      open
      onClose={onClose}
      title={`New password for ${person.name}`}
      detail="They'll be signed out everywhere"
      width={420}
      footer={
        <>
          <button type="button" className={buttonClass("secondary")} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="reset" className={buttonClass()} disabled={pending || !password}>
            {pending ? <Spinner /> : null} Set password
          </button>
        </>
      }
    >
      <form
        id="reset"
        onSubmit={(e) => {
          e.preventDefault();
          save(() => resetStaffPassword({ id: person.id, password }), { success: "Password changed", done: onClose });
        }}
      >
        <TextField label="New password" value={password} onChange={setPassword} error={errors.password} hint="At least 10 characters. Tell it to them in person." autoComplete="off" autoFocus />
      </form>
    </Dialog>
  );
}
