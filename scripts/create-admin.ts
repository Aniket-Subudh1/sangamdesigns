/* Creates the owner's login, or resets its password. The password is never shown or logged. */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { collections, ensureIndexes, getClient } from "@/lib/server/db";
import { createUser, setPassword } from "@/lib/server/users";

let hidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();

async function ask(question: string, secret = false) {
  process.stdout.write(question);
  hidden = secret;
  const { value } = await lines.next();
  hidden = false;
  if (secret) process.stdout.write("\n");
  return String(value ?? "").trim();
}

async function main() {
  await ensureIndexes();
  const email = (await ask("Email: ")).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("That doesn't look like an email address.");
  const existing = await (await collections()).users.findOne({ email });
  const name = existing ? existing.name : await ask("Name: ");
  if (!name) throw new Error("Please enter a name.");
  if (existing && (await ask(`${existing.name} already has a login. Reset the password? (y/N) `)).toLowerCase() !== "y") return console.log("Nothing was changed.");
  const password = await ask("Password (at least 10 characters, hidden while you type): ", true);
  if ((await ask("Same password again: ", true)) !== password) throw new Error("The passwords didn't match. Nothing was changed.");
  if (existing) {
    await setPassword(existing._id, password);
    console.log("Password changed. Sign in at /admin.");
  } else {
    await createUser({ name, email, password, role: "owner", permissions: [] });
    console.log("Owner login created. Sign in at /admin.");
  }
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    rl.close();
    await (await getClient()).close();
  });
