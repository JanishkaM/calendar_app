import { cp, mkdir, readdir, rm } from "node:fs/promises";

await cp("public", ".next/standalone/public", { recursive: true });
await mkdir(".next/standalone/.next/static", { recursive: true });
await cp(".next/static", ".next/standalone/.next/static", { recursive: true });
for (const file of await readdir(".next/standalone")) {
  if (file.startsWith(".env")) {
    await rm(`.next/standalone/${file}`, { recursive: true, force: true });
  }
}
