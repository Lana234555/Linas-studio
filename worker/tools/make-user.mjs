// Prints one ADMIN_USERS entry. The password is typed in, never stored in a file.
// Usage: node worker/tools/make-user.mjs name@example.com
import { webcrypto as C } from "node:crypto";
import { createInterface } from "node:readline";
const email = (process.argv[2] || "").trim().toLowerCase();
if (!email.includes("@")) { console.error("Usage: node make-user.mjs name@example.com"); process.exit(1); }
const rl = createInterface({ input: process.stdin, output: process.stderr });
rl.question("Пароль (мінімум 12 символів): ", async (pw) => {
  rl.close();
  if (pw.length < 12) { console.error("Закороткий пароль"); process.exit(1); }
  const salt = C.getRandomValues(new Uint8Array(16)), iter = 20000; // the hash is a Worker secret (not public), so this is enough and fits the free plan CPU limit
  const base = await C.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await C.subtle.deriveBits({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, 256);
  const b64 = (u) => Buffer.from(u).toString("base64");
  console.log(JSON.stringify({ email, salt: b64(salt), hash: b64(new Uint8Array(bits)), iter }));
});
