// Exports the production D1 database into backups/ with a UTC timestamp, then prunes old
// local files (keeps the 14 newest). Run manually with `npm run db:backup`, or let the
// scheduled D1 backup GitHub Action do it (requires the CLOUDFLARE_API_TOKEN and
// CLOUDFLARE_ACCOUNT_ID repository secrets — see .github/workflows/d1-backup.yml).
// Backups contain customer data: never commit them (backups/ is gitignored).
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const DATABASE = "akarino-db";
const KEEP = 14;

const backupsDir = path.resolve(process.cwd(), "backups");
mkdirSync(backupsDir, { recursive: true });

const stamp = new Date().toISOString().replace(/:/g, "-").replace(/\.\d+Z$/, "Z");
const output = path.join(backupsDir, `${DATABASE}-${stamp}.sql`);

const result = spawnSync(
  "npx",
  ["wrangler", "d1", "export", DATABASE, "--remote", "--output", output, "-y"],
  { stdio: "inherit", shell: process.platform === "win32" },
);
if (result.status !== 0) {
  console.error(`D1 export failed (exit ${result.status ?? "null"}). Older backups were kept.`);
  process.exit(1);
}

let size = 0;
try {
  size = statSync(output).size;
} catch {
  console.error("D1 export produced no file. Older backups were kept.");
  process.exit(1);
}
if (size === 0) {
  console.error("D1 export produced an empty file. Older backups were kept.");
  process.exit(1);
}

const files = readdirSync(backupsDir)
  .filter((name) => name.startsWith(`${DATABASE}-`) && name.endsWith(".sql"))
  .sort();
const removed = files.slice(0, Math.max(0, files.length - KEEP));
for (const name of removed) rmSync(path.join(backupsDir, name), { force: true });

console.log(`Backup written: ${output} (${(size / 1024).toFixed(1)} KB). Local backups kept: ${Math.min(files.length, KEEP)}.`);