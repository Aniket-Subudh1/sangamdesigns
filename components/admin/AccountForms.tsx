"use client";

import { useState } from "react";
import { changeOwnName, changeOwnPassword } from "@/app/admin/actions/account";
import { useSave } from "./AdminRoot";
import { Spinner } from "./Dialog";
import { TextField } from "./fields";
import { buttonClass, Card, CardHead } from "./ui";

export function AccountForms({ name: saved }: { name: string }) {
  const [name, setName] = useState(saved);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const naming = useSave();
  const changing = useSave();
  const mismatch = again !== "" && again !== password;
  return (
    <>
      <Card>
        <CardHead title="Your name" detail="Shown next to the changes you make" />
        <form
          className="flex flex-wrap items-end gap-3 px-4 pb-5 sm:px-5"
          onSubmit={(e) => {
            e.preventDefault();
            naming.save(() => changeOwnName({ name }), { success: "Name saved" });
          }}
        >
          <TextField label="Name" value={name} onChange={setName} error={naming.errors.name} autoComplete="name" className="flex-1" />
          <button type="submit" disabled={naming.pending || name === saved} className={buttonClass()}>
            {naming.pending ? <Spinner /> : null} Save
          </button>
        </form>
      </Card>
      <Card>
        <CardHead title="Change password" detail="This signs you out on your other devices" />
        <form
          className="grid gap-4 px-4 pb-5 sm:px-5"
          onSubmit={(e) => {
            e.preventDefault();
            changing.save(() => changeOwnPassword({ current, password }), {
              success: "Password changed",
              done: () => {
                setCurrent("");
                setPassword("");
                setAgain("");
              },
            });
          }}
        >
          <TextField label="Current password" type="password" value={current} onChange={setCurrent} error={changing.errors.current} autoComplete="current-password" required />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="New password" type="password" value={password} onChange={setPassword} error={changing.errors.password} hint="At least 10 characters" autoComplete="new-password" required />
            <TextField label="New password again" type="password" value={again} onChange={setAgain} error={mismatch ? "The passwords don't match" : undefined} autoComplete="new-password" required />
          </div>
          <button type="submit" disabled={changing.pending || !current || !password || again !== password} className={`${buttonClass()} justify-self-start`}>
            {changing.pending ? <Spinner /> : null} Change password
          </button>
        </form>
      </Card>
    </>
  );
}
