import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createSeedState } from "../../server/db/seed";

export function resetDemoData() {
  const file = process.env.LOCAL_DATA_FILE || path.join(process.cwd(), "data", "local-store.json");
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(createSeedState(), null, 2), "utf8");
}
