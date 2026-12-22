import "server-only";
import { randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import { getD1, publicState, readD1Store, resetD1ProductionStore, resetD1Store, transactD1 } from "./d1-store";
import { scopeState } from "@/server/auth/access";
import type { AppState, AuditLog, StoreData, User } from "./types";

async function localStore() {
  return import("./local-store");
}

export async function readStore(): Promise<StoreData> {
  const db = await getD1();
  if (db) return readD1Store(db);
  return (await localStore()).readLocalStore();
}

export interface TransactOptions {
  // Internal flag used by the CAPI dispatcher to update its own outbox records without recursing.
  skipCapiFlush?: boolean;
}

export async function transact<T>(mutation: (store: StoreData) => T | Promise<T>, options?: TransactOptions): Promise<T> {
  const db = await getD1();
  const result = db ? await transactD1(db, mutation) : await (await localStore()).transactLocal(mutation);
  if (!options?.skipCapiFlush && env.metaCapiDatasetId && env.metaCapiAccessToken) {
    try {
      const { flushPendingCapiEvents } = await import("@/server/meta/capi");
      await flushPendingCapiEvents();
    } catch (error) {
      // The lead change is already committed; pending events remain in the outbox for the retry job.
      console.error("Meta CAPI flush failed", error);
    }
  }
  return result;
}

export async function getAppState(user: User, collections?: readonly string[]): Promise<AppState> {
  const db = await getD1();
  if (db && collections?.length) {
    return scopeState(publicState(await readD1Store(db, collections)), user);
  }
  const store = await readStore();
  return scopeState(publicState(store), user);
}

export async function getStoreRevision(): Promise<number> {
  const db = await getD1();
  if (db) {
    const row = await db.prepare("SELECT revision FROM app_store WHERE store_key = ?").bind("org-akarino").first<{ revision: number }>();
    if (row) return Number(row.revision);
  }
  return (await readStore()).revision;
}

export async function resetDemoStore(): Promise<AppState> {
  const db = await getD1();
  if (db) return resetD1Store(db);
  return (await localStore()).resetLocalStore();
}

export async function resetProductionStore(): Promise<AppState> {
  const db = await getD1();
  if (db) return resetD1ProductionStore(db);
  return (await localStore()).resetLocalProductionStore();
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
  if (!record) throw new Error(`${label} غير موجود أو لم يعد متاحًا. حدّث الصفحة وحاول مرة أخرى.`);
  return record;
}
