import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { createSeedState } from "./seed";
import type { AppState, StoreData } from "./types";

const STORE_KEY = "org-akarino";
const MAX_TRANSACTION_ATTEMPTS = 5;

type D1Row = { payload: string; revision: number };

export async function getD1(): Promise<D1Database | null> {
  try {
    const context = await getCloudflareContext({ async: true });
    const db = (context.env as CloudflareEnv & { DB?: D1Database }).DB;
    return db ?? null;
  } catch {
    return null;
  }
}

function normalize(store: StoreData): StoreData {
  store.secrets ||= { meta: {}, google: {}, webhookEvents: [] };
  store.secrets.meta ||= {};
  store.secrets.google ||= {};
  store.secrets.webhookEvents ||= [];
  return store;
}

export async function readD1Store(db: D1Database): Promise<StoreData> {
  const row = await db.prepare("SELECT payload, revision FROM app_store WHERE store_key = ?").bind(STORE_KEY).first<D1Row>();
  if (row?.payload) {
    const store = JSON.parse(row.payload) as StoreData;
    store.revision = Number(row.revision ?? store.revision ?? 0);
    return normalize(store);
  }
  const seed = createSeedState();
  await db.prepare("INSERT OR IGNORE INTO app_store (store_key, revision, payload, updated_at) VALUES (?, ?, ?, datetime('now'))").bind(STORE_KEY, seed.revision, JSON.stringify(seed)).run();
  const inserted = await db.prepare("SELECT payload, revision FROM app_store WHERE store_key = ?").bind(STORE_KEY).first<D1Row>();
  if (inserted?.payload) {
    const store = JSON.parse(inserted.payload) as StoreData;
    store.revision = Number(inserted.revision ?? store.revision ?? 0);
    return normalize(store);
  }
  return seed;
}

export async function writeD1Store(db: D1Database, store: StoreData, expectedRevision?: number): Promise<void> {
  const revision = store.revision;
  const payload = JSON.stringify(store);
  if (expectedRevision === undefined) {
    await db.prepare("INSERT INTO app_store (store_key, revision, payload, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(store_key) DO UPDATE SET revision = excluded.revision, payload = excluded.payload, updated_at = excluded.updated_at").bind(STORE_KEY, revision, payload).run();
    return;
  }
  const result = await db.prepare("UPDATE app_store SET revision = ?, payload = ?, updated_at = datetime('now') WHERE store_key = ? AND revision = ?").bind(revision, payload, STORE_KEY, expectedRevision).run();
  if (!result.meta.changes) throw new Error("D1_STORE_CONFLICT");
}

export async function transactD1<T>(db: D1Database, mutation: (store: StoreData) => T | Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
    const store = await readD1Store(db);
    const expectedRevision = store.revision;
    const result = await mutation(store);
    store.revision = expectedRevision + 1;
    try {
      await writeD1Store(db, store, expectedRevision);
      return result;
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "D1_STORE_CONFLICT" || attempt === MAX_TRANSACTION_ATTEMPTS - 1) throw error;
    }
  }
  throw new Error("D1_STORE_CONFLICT");
}

export function publicState(store: StoreData): AppState {
  const publicState: Partial<StoreData> = { ...store };
  delete publicState.secrets;
  return structuredClone(publicState) as AppState;
}

export async function resetD1Store(db: D1Database): Promise<AppState> {
  const seed = createSeedState();
  await writeD1Store(db, seed);
  return publicState(seed);
}
