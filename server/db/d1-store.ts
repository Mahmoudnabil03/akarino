import "server-only";
import { recordCapiBusinessEvents, snapshotCapiBusinessState } from "@/server/meta/capi-outbox";
import { createProductionStore } from "./production-store";
import { createSeedState } from "./seed";
import type { AppState, StoreData } from "./types";

const STORE_KEY = "org-akarino";
const MAX_TRANSACTION_ATTEMPTS = 5;
const cloudflareContextSymbol = Symbol.for("__cloudflare-context__");

type D1Row = { payload: string; revision: number };
export type RecordRow = { collection: string; id: string; data: string; updated_at?: string };

const ARRAY_COLLECTIONS = [
  "users", "channels", "listings", "contacts", "conversations", "messages", "leads", "drafts",
  "feedback", "appointments", "officeVisits", "calendarConnections", "knowledge", "agentVersions",
  "evaluations", "imports", "auditLogs", "notifications", "learningSignals", "newsBookmarks",
] as const;

export function buildRecordRows(store: StoreData): RecordRow[] {
  const rows: RecordRow[] = [];
  for (const collection of ARRAY_COLLECTIONS) {
    const items = (store[collection] ?? []) as Array<{ id: string }>;
    for (const item of items) rows.push({ collection, id: item.id, data: JSON.stringify(item), updated_at: new Date().toISOString() });
  }
  rows.push({ collection: "organization", id: store.organization.id, data: JSON.stringify(store.organization), updated_at: new Date().toISOString() });
  rows.push({ collection: "automation", id: store.organization.id, data: JSON.stringify(store.automation), updated_at: new Date().toISOString() });
  rows.push({ collection: "secrets", id: store.organization.id, data: JSON.stringify(store.secrets), updated_at: new Date().toISOString() });
  // developmentNews is an optional singleton state object; only persist it once populated.
  if (store.developmentNews !== undefined) {
    rows.push({ collection: "developmentNews", id: store.organization.id, data: JSON.stringify(store.developmentNews), updated_at: new Date().toISOString() });
  }
  return rows;
}

export function applyRecordRows(base: StoreData, rows: RecordRow[]): StoreData {
  const store = structuredClone(base);
  const seen = new Set<string>();
  for (const row of rows) {
    const value = JSON.parse(row.data);
    if ((ARRAY_COLLECTIONS as readonly string[]).includes(row.collection)) {
      if (!seen.has(row.collection)) {
        (store as unknown as Record<string, unknown[]>)[row.collection] = [];
        seen.add(row.collection);
      }
      (store as unknown as Record<string, unknown[]>)[row.collection].push(value);
    } else if (row.collection === "organization") {
      store.organization = value;
    } else if (row.collection === "automation") {
      store.automation = value;
    } else if (row.collection === "secrets") {
      store.secrets = value;
    } else if (row.collection === "developmentNews") {
      store.developmentNews = value;
    }
  }
  store.revision = base.revision;
  return normalize(store);
}

export async function getD1(): Promise<D1Database | null> {
  // Read the OpenNext worker context only when the Worker runtime installed it.
  // Calling getCloudflareContext() from ordinary Next.js would start a local Wrangler/D1 context.
  const context = (globalThis as unknown as Record<symbol, { env?: CloudflareEnv & { DB?: D1Database } | undefined }>)[cloudflareContextSymbol];
  return context?.env?.DB ?? null;
}

function normalize(store: StoreData): StoreData {
  store.secrets ||= { meta: {}, google: {}, webhookEvents: [] };
  store.secrets.meta ||= {};
  store.secrets.google ||= {};
  store.secrets.webhookEvents ||= [];
  store.secrets.unansweredAlerts ||= [];
  store.secrets.capiEvents ||= [];
  // Optional collections added after the first production deploy; default to empty so old
  // stored payloads keep working without a migration.
  store.learningSignals ||= [];
  store.newsBookmarks ||= [];
  return store;
}

async function importRecordRows(db: D1Database, rows: RecordRow[]): Promise<void> {
  const statements = rows.map((row) => db.prepare(
    "INSERT INTO records (org_id, collection, id, data, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(org_id, collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
  ).bind(STORE_KEY, row.collection, row.id, row.data, row.updated_at ?? new Date().toISOString()));
  if (statements.length) await db.batch(statements);
}

function diffRecordRows(before: RecordRow[], after: RecordRow[]): { changed: RecordRow[]; deleted: RecordRow[] } {
  const beforeMap = new Map(before.map((row) => [`${row.collection}:${row.id}`, row]));
  const afterMap = new Map(after.map((row) => [`${row.collection}:${row.id}`, row]));
  const changed: RecordRow[] = [];
  for (const [key, row] of afterMap) {
    if (beforeMap.get(key)?.data !== row.data) changed.push(row);
  }
  const deleted = [...beforeMap].filter(([key]) => !afterMap.has(key)).map(([, row]) => row);
  return { changed, deleted };
}

export async function readD1Store(db: D1Database, collections?: readonly string[]): Promise<StoreData> {
  const row = await db.prepare("SELECT payload, revision FROM app_store WHERE store_key = ?").bind(STORE_KEY).first<D1Row>();
  let recordRows: RecordRow[] = [];
  try {
    const collectionFilter = collections?.length
      ? ` AND collection IN (${collections.map(() => "?").join(", ")})`
      : "";
    let query = db.prepare(`SELECT collection, id, data, updated_at FROM records WHERE org_id = ?${collectionFilter}`).bind(STORE_KEY);
    if (collections?.length) query = db.prepare(`SELECT collection, id, data, updated_at FROM records WHERE org_id = ?${collectionFilter}`).bind(STORE_KEY, ...collections);
    const result = await query.all<RecordRow>();
    recordRows = result.results ?? [];
  } catch {
    recordRows = [];
  }

  if (recordRows.length) {
    const base = row?.payload ? JSON.parse(row.payload) as StoreData : createSeedState();
    const store = applyRecordRows(base, recordRows);
    store.revision = Number(row?.revision ?? store.revision ?? 0);
    return normalize(store);
  }

  if (row?.payload) {
    const oldStore = JSON.parse(row.payload) as StoreData;
    oldStore.revision = Number(row.revision ?? oldStore.revision ?? 0);
    const imported = buildRecordRows(normalize(oldStore));
    await importRecordRows(db, imported);
    return normalize(oldStore);
  }

  const seed = createSeedState();
  await db.prepare("INSERT OR IGNORE INTO app_store (store_key, revision, payload, updated_at) VALUES (?, ?, ?, datetime('now'))").bind(STORE_KEY, seed.revision, JSON.stringify(seed)).run();
  await importRecordRows(db, buildRecordRows(seed));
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
  if (expectedRevision === undefined) {
    await db.prepare("INSERT INTO app_store (store_key, revision, payload, updated_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(store_key) DO UPDATE SET revision = excluded.revision, payload = excluded.payload, updated_at = excluded.updated_at").bind(STORE_KEY, revision, JSON.stringify(store)).run();
    await importRecordRows(db, buildRecordRows(store));
    return;
  }

  const current = await db.prepare("SELECT revision FROM app_store WHERE store_key = ?").bind(STORE_KEY).first<{ revision: number }>();
  if (Number(current?.revision) !== expectedRevision) throw new Error("D1_STORE_CONFLICT");

  const before = await readD1Store(db);
  before.revision = expectedRevision;
  const { changed, deleted } = diffRecordRows(buildRecordRows(before), buildRecordRows(store));
  const statements = [];
  for (const row of changed) {
    statements.push(db.prepare(
      "INSERT INTO records (org_id, collection, id, data, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(org_id, collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at WHERE EXISTS (SELECT 1 FROM app_store WHERE store_key = ? AND revision = ?)",
    ).bind(STORE_KEY, row.collection, row.id, row.data, row.updated_at ?? new Date().toISOString(), STORE_KEY, expectedRevision));
  }
  for (const row of deleted) {
    statements.push(db.prepare(
      "DELETE FROM records WHERE org_id = ? AND collection = ? AND id = ? AND EXISTS (SELECT 1 FROM app_store WHERE store_key = ? AND revision = ?)",
    ).bind(STORE_KEY, row.collection, row.id, STORE_KEY, expectedRevision));
  }
  statements.push(db.prepare(
    "UPDATE app_store SET revision = ?, updated_at = datetime('now') WHERE store_key = ? AND revision = ?",
  ).bind(revision, STORE_KEY, expectedRevision));
  const results = await db.batch(statements);
  const revisionResult = results[results.length - 1];
  if (!revisionResult || !revisionResult.meta.changes) throw new Error("D1_STORE_CONFLICT");
}

export async function transactD1<T>(db: D1Database, mutation: (store: StoreData) => T | Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
    const store = await readD1Store(db);
    const expectedRevision = store.revision;
    const capiBefore = snapshotCapiBusinessState(store);
    const result = await mutation(store);
    recordCapiBusinessEvents(store, capiBefore);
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
  // Embedding vectors are server-side only; the UI never needs them and the payload stays small.
  const publicState: Partial<StoreData> = { ...store, knowledge: store.knowledge.map(({ embedding: _embedding, ...entry }) => { void _embedding; return entry; }) };
  delete publicState.secrets;
  return structuredClone(publicState) as AppState;
}

export async function resetD1Store(db: D1Database): Promise<AppState> {
  const seed = createSeedState();
  await writeD1Store(db, seed);
  return publicState(seed);
}

export async function resetD1ProductionStore(db: D1Database): Promise<AppState> {
  const store = createProductionStore();
  await writeD1Store(db, store);
  return publicState(store);
}
