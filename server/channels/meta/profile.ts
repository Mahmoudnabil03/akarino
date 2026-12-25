import "server-only";
import { env } from "@/lib/env";
import { isPlaceholderContactName } from "@/lib/contact-names";
import { decryptToken } from "@/lib/encryption/token";
import { audit, readStore, transact } from "@/server/db/repository";
import type { StoreData } from "@/server/db/types";

export type MetaProfileProvider = "messenger" | "instagram";

export interface MetaProfile {
  name?: string;
  username?: string;
}

export interface MetaProfileEnrichment {
  updated: boolean;
  name?: string;
  reason?: "contact_not_found" | "already_named" | "channel_not_connected" | "profile_unavailable" | "recent_failure";
}

// Messenger and Instagram messaging webhooks carry only a scoped user id (PSID / IGSID);
// the human name lives behind Meta's Graph API, which needs the connected channel token.
const PROFILE_FAILURE_TTL = 30 * 60_000;
const MAX_FAILURE_ENTRIES = 500;
const recentFailures = new Map<string, number>();
const PROFILE_TIMEOUT_MS = 6_000;

export function isMetaProfileProvider(provider: string): provider is MetaProfileProvider {
  return provider === "messenger" || provider === "instagram";
}

function channelToken(store: StoreData, provider: MetaProfileProvider): string | undefined {
  const channel = store.channels.find((item) => item.provider === provider);
  const encrypted = channel ? store.secrets.meta[channel.id]?.encryptedToken : undefined;
  if (!encrypted) return undefined;
  try { return decryptToken(encrypted); } catch { return undefined; }
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function profileFromParticipant(provider: MetaProfileProvider, participant: Record<string, unknown>): MetaProfile | null {
  const name = text(participant.name);
  const username = text(participant.username) || undefined;
  if (provider === "messenger") return name ? { name } : null;
  const display = name || (username ? `@${username}` : "");
  return display ? { name: display, username } : null;
}

// Page Conversations API: GET /me/conversations returns each thread with its participants,
// including the customer's profile name. This works with the Page token already connected
// for messaging, unlike the User Profile API which needs extra Meta App Review features.
export function parseMetaConversationProfile(provider: MetaProfileProvider, externalId: string, payload: unknown): MetaProfile | null {
  if (!payload || typeof payload !== "object") return null;
  const data = (payload as { data?: unknown }).data;
  if (!Array.isArray(data)) return null;
  for (const row of data) {
    const participants = (row as { participants?: { data?: unknown } } | null)?.participants?.data;
    if (!Array.isArray(participants)) continue;
    for (const participant of participants) {
      if (!participant || typeof participant !== "object") continue;
      const record = participant as Record<string, unknown>;
      if (text(record.id) !== externalId) continue;
      const profile = profileFromParticipant(provider, record);
      if (profile) return profile;
    }
  }
  return null;
}

export function parseMetaProfile(provider: MetaProfileProvider, payload: unknown): MetaProfile | null {
  if (!payload || typeof payload !== "object") return null;
  const body = payload as { first_name?: unknown; last_name?: unknown; name?: unknown; username?: unknown; error?: unknown };
  if (body.error) return null;
  if (provider === "messenger") {
    const fullName = [text(body.first_name), text(body.last_name)].filter(Boolean).join(" ");
    const name = fullName || text(body.name);
    return name ? { name } : null;
  }
  const username = text(body.username) || undefined;
  const name = text(body.name) || (username ? `@${username}` : "");
  return name ? { name, username } : null;
}

async function graphGet(path: string, accessToken: string, fetchImpl: typeof fetch): Promise<unknown> {
  const separator = path.includes("?") ? "&" : "?";
  const response = await fetchImpl(`https://graph.facebook.com/${env.metaGraphVersion}${path}${separator}access_token=${encodeURIComponent(accessToken)}`, {
    signal: AbortSignal.timeout(PROFILE_TIMEOUT_MS), cache: "no-store",
  });
  if (!response.ok) return null;
  return response.json();
}

async function fetchProfileFromConversations(provider: MetaProfileProvider, externalId: string, accessToken: string, fetchImpl: typeof fetch): Promise<MetaProfile | null> {
  const fields = provider === "instagram" ? "participants{name,username,id}" : "participants{name,id}";
  const base = `/me/conversations?fields=${encodeURIComponent(fields)}`;
  // Messenger supports filtering by PSID directly; Instagram threads are recent-first only.
  if (provider === "messenger") {
    try {
      const filtered = parseMetaConversationProfile(provider, externalId, await graphGet(`${base}&user_id=${encodeURIComponent(externalId)}`, accessToken, fetchImpl));
      if (filtered) return filtered;
    } catch { /* fall through to the recent conversations list */ }
  }
  const list = await graphGet(`${base}${provider === "instagram" ? "&platform=instagram" : ""}&limit=100`, accessToken, fetchImpl);
  return parseMetaConversationProfile(provider, externalId, list);
}

// Primary source is the Page Conversations list. The direct User Profile API is kept as a
// secondary source for apps that already have the Business Asset User Profile Access feature.
export async function fetchMetaProfile(
  provider: MetaProfileProvider, externalId: string, accessToken: string, fetchImpl: typeof fetch = fetch,
): Promise<MetaProfile | null> {
  if (!externalId || !accessToken) return null;
  try {
    const viaConversations = await fetchProfileFromConversations(provider, externalId, accessToken, fetchImpl);
    if (viaConversations) return viaConversations;
  } catch { /* try the direct profile endpoint below */ }
  const fields = provider === "messenger" ? "first_name,last_name" : "name,username";
  try {
    return parseMetaProfile(provider, await graphGet(`/${encodeURIComponent(externalId)}?fields=${fields}`, accessToken, fetchImpl));
  } catch { return null; }
}

// Best-effort name backfill: updates only contacts still carrying a channel placeholder so
// real names set by the team are never overwritten. Network/Graph failures are remembered
// briefly so each incoming webhook does not retry a broken lookup.
export async function enrichMetaContactProfile(provider: MetaProfileProvider, externalId: string, options?: { force?: boolean }): Promise<MetaProfileEnrichment> {
  const key = `${provider}:${externalId}`;
  const failedAt = recentFailures.get(key);
  if (!options?.force && failedAt && Date.now() - failedAt < PROFILE_FAILURE_TTL) return { updated: false, reason: "recent_failure" };

  const snapshot = await readStore();
  const existing = snapshot.contacts.find((item) => item.username === externalId);
  if (!existing) return { updated: false, reason: "contact_not_found" };
  if (!isPlaceholderContactName(existing.name)) return { updated: false, name: existing.name, reason: "already_named" };
  const token = channelToken(snapshot, provider);
  if (!token) return { updated: false, reason: "channel_not_connected" };

  const profile = await fetchMetaProfile(provider, externalId, token);
  const name = profile?.name || (profile?.username ? `@${profile.username}` : undefined);
  if (!name) {
    recentFailures.set(key, Date.now());
    while (recentFailures.size > MAX_FAILURE_ENTRIES) {
      const oldest = recentFailures.keys().next().value;
      if (oldest === undefined) break;
      recentFailures.delete(oldest);
    }
    return { updated: false, reason: "profile_unavailable" };
  }
  recentFailures.delete(key);

  const updated = await transact((store) => {
    const contact = store.contacts.find((item) => item.username === externalId);
    if (!contact || !isPlaceholderContactName(contact.name)) return false;
    contact.name = name;
    audit(store, { actorId: "system", action: "contact.profile_enriched", entityType: "contact", entityId: contact.id, metadata: { provider } });
    return true;
  });
  return updated ? { updated: true, name } : { updated: false, name, reason: "already_named" };
}
