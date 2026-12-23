import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { encryptToken } from "@/lib/encryption/token";
import { audit, now, readStore, transact } from "@/server/db/repository";

type Provider = "messenger" | "instagram";
type FailureCode = "meta-state" | "meta-exchange" | "meta-pages" | "meta-no-page" | "meta-no-instagram" | "meta-persist";
type GraphError = { message?: string; code?: number; error_subcode?: number; type?: string };
type Page = { id: string; name: string; access_token?: string; instagram_business_account?: { id: string; username?: string } };

const graphUrl = (path: string, params?: Record<string, string>) =>
  `https://graph.facebook.com/${env.metaGraphVersion}/${path}${params ? `?${new URLSearchParams(params)}` : ""}`;

async function graph<T>(path: string, params?: Record<string, string>): Promise<{ ok: boolean; status: number; body: T & { error?: GraphError } }> {
  const response = await fetch(graphUrl(path, params), { signal: AbortSignal.timeout(15_000) });
  let body: unknown = null;
  try { body = await response.json(); } catch { body = null; }
  return { ok: response.ok, status: response.status, body: (body || {}) as T & { error?: GraphError } };
}

// Short, printable reason text safe to echo back in the URL (no tokens, no newlines).
function shortReason(value: string | undefined, limit = 200): string {
  return (value || "").replace(/\s+/g, " ").replace(/[^\p{L}\p{N} .,:_'()\-/@#%&+]/gu, "").trim().slice(0, limit);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const cookie = request.cookies.get("akarino-meta-oauth")?.value;
  const dialogError = request.nextUrl.searchParams.get("error_description") || request.nextUrl.searchParams.get("error");
  const resultUrl = new URL("/settings?tab=integrations", request.url);

  const finish = (params: Record<string, string> = {}) => {
    for (const [key, value] of Object.entries(params)) resultUrl.searchParams.set(key, value);
    const response = NextResponse.redirect(resultUrl);
    response.cookies.delete("akarino-meta-oauth");
    return response;
  };

  if (!code || !state || !cookie) return finish({ error: "meta-state", reason: shortReason(dialogError || "") });

  let saved: { state: string; userId: string; provider: Provider };
  try {
    saved = JSON.parse(cookie) as { state: string; userId: string; provider: Provider };
  } catch {
    return finish({ error: "meta-state" });
  }
  if (saved.state !== state) return finish({ error: "meta-state", reason: "OAuth state mismatch" });

  // Look up the channel once so failure audits point at the real channel record.
  let channelId = `channel-${saved.provider}`;
  let previousPageId: string | undefined;
  try {
    const store = await readStore();
    const channel = store.channels.find((item) => item.provider === saved.provider);
    if (channel) channelId = channel.id;
    previousPageId = channel?.accountName?.match(/(\d{6,})/)?.[1];
  } catch { /* preference only */ }

  const fail = async (error: FailureCode, reason: string, metadata: Record<string, unknown> = {}) => {
    console.error(`Meta OAuth failed [${error}]`, reason);
    try {
      await transact((store) => {
        audit(store, {
          actorId: saved.userId,
          action: "meta.oauth_failed",
          entityType: "channel",
          entityId: channelId,
          metadata: { provider: saved.provider, code: error, reason: shortReason(reason, 400), ...metadata },
        });
      });
    } catch { /* diagnostics must never break the redirect */ }
    return finish({ error, reason: shortReason(reason), provider: saved.provider });
  };

  const redirectUri = `${env.appUrl.replace(/\/$/, "")}/api/oauth/meta/callback`;

  // Stage 1 — exchange the authorization code for a user access token.
  const exchange = await graph<{ access_token?: string; expires_in?: number }>("oauth/access_token", {
    client_id: env.metaAppId,
    client_secret: env.metaAppSecret,
    redirect_uri: redirectUri,
    code,
  });
  if (!exchange.body.access_token) {
    return fail("meta-exchange", exchange.body.error?.message || `HTTP ${exchange.status}`, {
      status: exchange.status,
      graphCode: exchange.body.error?.code,
      graphSubcode: exchange.body.error?.error_subcode,
    });
  }

  let activeToken = exchange.body.access_token;
  let expiresAt = exchange.body.expires_in ? new Date(Date.now() + exchange.body.expires_in * 1000).toISOString() : undefined;

  // Stage 2 — upgrade to a long-lived token when Meta allows it (Login for Business may already return one).
  const longLived = await graph<{ access_token?: string; expires_in?: number }>("oauth/access_token", {
    grant_type: "fb_exchange_token",
    client_id: env.metaAppId,
    client_secret: env.metaAppSecret,
    fb_exchange_token: activeToken,
  });
  if (longLived.body.access_token) {
    activeToken = longLived.body.access_token;
    if (longLived.body.expires_in) expiresAt = new Date(Date.now() + longLived.body.expires_in * 1000).toISOString();
  }

  // Stage 3 — identity + granted scopes (used for precise diagnostics and data-deletion matching).
  let connectedByFbUserId: string | undefined;
  const me = await graph<{ id?: string; name?: string }>("me", { fields: "id,name", access_token: activeToken });
  if (me.body.id) connectedByFbUserId = String(me.body.id);

  let scopes: string[] = [];
  try {
    const debug = await graph<{ data?: { scopes?: string[]; is_valid?: boolean } }>("debug_token", {
      input_token: activeToken,
      access_token: `${env.metaAppId}|${env.metaAppSecret}`,
    });
    scopes = debug.body.data?.scopes || [];
  } catch { /* optional */ }

  // Stage 4 — find manageable Pages. Try the richest field set first, then degrade so a missing
  // optional permission cannot hide a page we can still use.
  let pages: Page[] = [];
  let pagesError = "";
  for (const fields of ["id,name,access_token,instagram_business_account{id,username}", "id,name,access_token"]) {
    const result = await graph<{ data?: Page[] }>("me/accounts", { fields, limit: "100", access_token: activeToken });
    if (result.ok && Array.isArray(result.body.data)) {
      pages = result.body.data.filter((page) => page?.id);
      if (pages.length) break;
    } else if (!result.ok) {
      pagesError = result.body.error?.message || `HTTP ${result.status}`;
    }
  }
  if (!pages.length) {
    const nested = await graph<{ accounts?: { data?: Page[] } }>("me", {
      fields: "accounts.limit(100){id,name,access_token,instagram_business_account{id,username}}",
      access_token: activeToken,
    });
    if (nested.ok && nested.body.accounts?.data?.length) pages = nested.body.accounts.data.filter((page) => page?.id);
    else if (!pagesError) pagesError = nested.body.error?.message || "";
  }
  if (!pages.length) {
    const reason = pagesError
      || (scopes.includes("pages_show_list")
        ? "لم تُعد Meta أي صفحة لهذا الحساب رغم منح pages_show_list. تأكد من اختيار الصفحة في نافذة Meta."
        : "لم يمنح التطبيق صلاحية pages_show_list، لذلك لا يمكن قراءة صفحاتك.");
    return fail("meta-pages", reason, { scopes: scopes.join(","), fbUserId: connectedByFbUserId });
  }

  // Stage 5 — pick the page. Prefer the page already connected, then any page with a token.
  const usable = pages.filter((page) => page.access_token);
  const candidate = saved.provider === "instagram"
    ? usable.find((page) => page.instagram_business_account && page.id === previousPageId)
      ?? usable.find((page) => page.instagram_business_account)
    : usable.find((page) => page.id === previousPageId) ?? usable[0];

  if (!candidate) {
    if (saved.provider === "instagram") {
      const reason = scopes.includes("instagram_basic")
        ? `لا يوجد حساب Instagram احترافي مرتبط بالصفحات المتاحة (${pages.map((page) => page.name).slice(0, 5).join("، ") || "بدون اسم"}). اربط الحساب بالصفحة من إعدادات الصفحة.`
        : "التطبيق لم يحصل على صلاحية instagram_basic، لذلك لا يمكنه قراءة حساب Instagram المرتبط بالصفحة.";
      return fail("meta-no-instagram", reason, { scopes: scopes.join(","), fbUserId: connectedByFbUserId, pageCount: pages.length });
    }
    return fail("meta-no-page", pagesError || "لم تُعد Meta أي صفحة مع رمز وصول صالح لهذا الحساب.", { scopes: scopes.join(","), fbUserId: connectedByFbUserId });
  }

  // Stage 6 — persist the encrypted page token and subscribe the Page to Messenger webhook fields.
  // App-level subscriptions live on the Meta app, but each Page must also be subscribed at the
  // Page level or Meta delivers nothing for it.
  const pageToken = candidate.access_token as string;
  // leadgen/leadgen_update make the Page deliver Instant Form submissions to the app webhook,
  // which server/meta/leadgen.ts ingests as CRM leads.
  const subscribedFields = ["messages", "messaging_postbacks", "message_echoes", "message_reactions", "message_reads", "message_deliveries", "messaging_optins", "messaging_referrals", "standby", "leadgen", "leadgen_update"];
  let pageSubscribed = false;
  let subscribeError = "";
  try {
    const subscribeResponse = await fetch(graphUrl(`${candidate.id}/subscribed_apps`), {
      method: "POST",
      body: new URLSearchParams({ subscribed_fields: subscribedFields.join(","), access_token: pageToken }),
      signal: AbortSignal.timeout(15_000),
    });
    const subscribeBody = await subscribeResponse.json().catch(() => null) as { success?: boolean; error?: GraphError } | null;
    pageSubscribed = Boolean(subscribeResponse.ok && subscribeBody?.success);
    if (!pageSubscribed) subscribeError = shortReason(subscribeBody?.error?.message || `HTTP ${subscribeResponse.status}`, 160);
  } catch (error) {
    subscribeError = error instanceof Error ? shortReason(error.message, 160) : "network error";
  }
  try {
    await transact((store) => {
      const channel = store.channels.find((item) => item.provider === saved.provider);
      if (!channel) throw new Error("Channel not found");
      store.secrets.meta[channel.id] = { encryptedToken: encryptToken(pageToken), expiresAt, connectedByFbUserId };
      channel.status = "connected";
      channel.lastSyncAt = now();
      channel.accountName = saved.provider === "instagram" ? `@${candidate.instagram_business_account?.username || candidate.name}` : candidate.name;
      channel.detail = pageSubscribed
        ? "تم الربط عبر OAuth وتفعيل استقبال الـ webhook للصفحة تلقائيًا. اختبر الآن بحساب مصرّح."
        : "تم الربط عبر OAuth، لكن تعذر تفعيل استقبال الـ webhook للصفحة تلقائيًا. راجع صلاحية pages_manage_metadata في لوحة Meta.";
      audit(store, {
        actorId: saved.userId,
        action: "meta.connected",
        entityType: "channel",
        entityId: channel.id,
        metadata: {
          provider: saved.provider,
          pageId: candidate.id,
          instagramId: candidate.instagram_business_account?.id,
          fbUserId: connectedByFbUserId,
          scopes: scopes.join(","),
          pageSubscribed,
          subscribeError: subscribeError || undefined,
        },
      });
    });
  } catch (error) {
    return fail("meta-persist", error instanceof Error ? error.message : String(error), { pageId: candidate.id });
  }

  return finish({ connected: saved.provider });
}
