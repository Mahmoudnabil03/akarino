import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { recordCapiBusinessEvents, snapshotCapiBusinessState } from "@/server/meta/capi-outbox";
import { createProductionStore } from "./production-store";
import { createSeedState } from "./seed";
import type { AppState, StoreData } from "./types";

const globalStore = globalThis as unknown as { __akarinoWriteQueue?: Promise<void> };
const dataFile = process.env.LOCAL_DATA_FILE || path.join(process.cwd(), "data", "local-store.json");

async function persist(store: StoreData): Promise<void> {
  await fs.mkdir(path.dirname(dataFile), { recursive: true });
  const temporary = `${dataFile}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(temporary, dataFile);
}

export async function readLocalStore(): Promise<StoreData> {
  try {
    const raw = await fs.readFile(/* turbopackIgnore: true */ dataFile, "utf8");
    const parsed = JSON.parse(raw) as StoreData;
    parsed.secrets ||= { meta: {}, google: {}, webhookEvents: [] };
    parsed.secrets.meta ||= {}; parsed.secrets.google ||= {}; parsed.secrets.webhookEvents ||= []; parsed.secrets.unansweredAlerts ||= []; parsed.secrets.capiEvents ||= [];
    parsed.learningSignals ||= [];
    parsed.newsBookmarks ||= [];
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const seed = createSeedState();
    await persist(seed);
    return seed;
  }
}

export async function transactLocal<T>(mutation: (store: StoreData) => T | Promise<T>): Promise<T> {
  const previous = globalStore.__akarinoWriteQueue || Promise.resolve();
  const operation = previous.catch(() => undefined).then(async () => {
    const store = await readLocalStore();
    const capiBefore = snapshotCapiBusinessState(store);
    const result = await mutation(store);
    recordCapiBusinessEvents(store, capiBefore);
    store.revision += 1;
    await persist(store);
    return result;
  });
  globalStore.__akarinoWriteQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export function publicState(store: StoreData): AppState {
  // Embedding vectors are server-side only; the UI never needs them and the payload stays small.
  const publicState: Partial<StoreData> = { ...store, knowledge: store.knowledge.map(({ embedding: _embedding, ...entry }) => { void _embedding; return entry; }) };
  delete publicState.secrets;
  return structuredClone(publicState) as AppState;
}

export async function resetLocalStore(): Promise<AppState> {
  const seed = createSeedState();
  await persist(seed);
  return publicState(seed);
}

export async function resetLocalProductionStore(): Promise<AppState> {
  const store = createProductionStore();
  await persist(store);
  return publicState(store);
}
