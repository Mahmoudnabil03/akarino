import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createSeedState } from "./seed";
import type { AppState, AuditLog, StoreData } from "./types";

const globalStore = globalThis as unknown as { __akarinoWriteQueue?: Promise<void> };
const dataFile = process.env.LOCAL_DATA_FILE || path.join(process.cwd(), "data", "local-store.json");

async function persist(store: StoreData): Promise<void> {
  await fs.mkdir(path.dirname(dataFile), { recursive: true });
  const temporary = `${dataFile}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(temporary, dataFile);
}

export async function readStore(): Promise<StoreData> {
  try {
    const raw = await fs.readFile(/* turbopackIgnore: true */ dataFile, "utf8");
    const parsed = JSON.parse(raw) as StoreData;
    parsed.secrets ||= { meta: {}, google: {}, webhookEvents: [] };
    parsed.secrets.meta ||= {}; parsed.secrets.google ||= {}; parsed.secrets.webhookEvents ||= [];
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const seed = createSeedState();
    await persist(seed);
    return seed;
  }
}

export async function transact<T>(mutation: (store: StoreData) => T | Promise<T>): Promise<T> {
  const previous = globalStore.__akarinoWriteQueue || Promise.resolve();
  const operation = previous.catch(() => undefined).then(async () => {
    const store = await readStore();
    const result = await mutation(store);
    store.revision += 1;
    await persist(store);
    return result;
  });
  globalStore.__akarinoWriteQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export async function getAppState(): Promise<AppState> {
  const store = await readStore();
  const publicState: Partial<StoreData> = { ...store };
  delete publicState.secrets;
  return structuredClone(publicState) as AppState;
}

export async function resetDemoStore(): Promise<AppState> {
  const seed = createSeedState();
  await persist(seed);
  return getAppState();
}

export function id(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

export function now(): string {
  return new Date().toISOString();
}

export function audit(
  store: StoreData,
  entry: Omit<AuditLog, "id" | "organizationId" | "createdAt"> & { organizationId?: string },
): void {
  store.auditLogs.unshift({
    id: id("audit"),
    organizationId: entry.organizationId || store.organization.id,
    actorId: entry.actorId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    metadata: entry.metadata,
    createdAt: now(),
  });
  store.auditLogs = store.auditLogs.slice(0, 1000);
}

export function requireRecord<T>(record: T | undefined, label = "السجل"): T {
  if (!record) throw new Error(`${label} غير موجود أو لا تملك صلاحية الوصول إليه.`);
  return record;
}
