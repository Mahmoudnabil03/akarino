import { promises as fs } from "node:fs";
import path from "node:path";
import { createSeedState } from "../server/db/seed";

async function main() {
  const file = process.env.LOCAL_DATA_FILE || path.join(process.cwd(), "data", "local-store.json");
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(createSeedState(), null, 2), "utf8");
  console.log(`Demo workspace reset: ${file}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
