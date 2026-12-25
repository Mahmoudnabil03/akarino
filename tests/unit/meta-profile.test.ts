import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPlaceholderContactName } from "@/lib/contact-names";
import { fetchMetaProfile, parseMetaConversationProfile, parseMetaProfile } from "@/server/channels/meta/profile";

const temporaryFile = path.join(process.cwd(), "data", `test-profile-${process.pid}.json`);
const encryptionKey = Buffer.alloc(32, 7).toString("base64");
const PSID = "29836889365949681";

function conversationsResponse(...participants: Array<{ id: string; name?: string; username?: string }>): Response {
  return Response.json({ data: [{ id: `t_${participants[0]?.id ?? "1"}`, participants: { data: participants } }] });
}

function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  return vi.fn((input: RequestInfo | URL, init?: RequestInit) => Promise.resolve(handler(String(input), init))) as unknown as typeof fetch;
}

beforeEach(() => {
  vi.resetModules();
  process.env.LOCAL_DATA_FILE = temporaryFile;
  process.env.TOKEN_ENCRYPTION_KEY = encryptionKey;
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TOKEN_ENCRYPTION_KEY;
  delete process.env.LOCAL_DATA_FILE;
  try { fs.rmSync(temporaryFile, { force: true }); } catch { /* best-effort cleanup */ }
});

async function seedMessengerContact(name = "عميل Messenger"): Promise<void> {
  const { encryptToken } = await import("@/lib/encryption/token");
  const { resetDemoStore, transact } = await import("@/server/db/repository");
  await resetDemoStore();
  await transact((store) => {
    const channel = store.channels.find((item) => item.provider === "messenger");
    if (!channel) throw new Error("seed messenger channel missing");
    store.secrets.meta[channel.id] = { encryptedToken: encryptToken("page-token-123") };
    store.contacts.unshift({
      id: "contact-psid", organizationId: store.organization.id, name, username: PSID,
      consentToContact: true, avatarColor: "#79A99E", createdAt: new Date().toISOString(),
    });
  });
}

describe("contact name placeholders", () => {
  it("recognizes channel placeholders but not real names", () => {
    for (const value of [undefined, "", "   ", "عميل Messenger", "عميل Instagram", "معلق", "عميل نموذج 123456"]) {
      expect(isPlaceholderContactName(value)).toBe(true);
    }
    for (const value of ["أحمد سامي", "Ahmed Sami", "Mona Adel", "شركة عقارات"]) {
      expect(isPlaceholderContactName(value)).toBe(false);
    }
  });
});

describe("Meta profile parsing", () => {
  it("builds a Messenger full name from first and last name", () => {
    expect(parseMetaProfile("messenger", { first_name: "Ahmed", last_name: "Sami" })).toEqual({ name: "Ahmed Sami" });
    expect(parseMetaProfile("messenger", { first_name: "Mona" })).toEqual({ name: "Mona" });
    expect(parseMetaProfile("messenger", { name: "Legacy Name" })).toEqual({ name: "Legacy Name" });
  });

  it("maps Instagram names and usernames and ignores Graph errors", () => {
    expect(parseMetaProfile("instagram", { name: "Mona Adel", username: "mona.adel" })).toEqual({ name: "Mona Adel", username: "mona.adel" });
    expect(parseMetaProfile("instagram", { username: "mona.adel" })).toEqual({ name: "@mona.adel", username: "mona.adel" });
    expect(parseMetaProfile("messenger", { error: { message: "Invalid OAuth access token" } })).toBeNull();
    expect(parseMetaProfile("messenger", {})).toBeNull();
  });

  it("finds the matching participant in Page conversation threads", () => {
    expect(parseMetaConversationProfile("messenger", PSID, {
      data: [{ participants: { data: [{ id: "page-1", name: "Assets real estate" }, { id: PSID, name: "أحمد سامي" }] } }],
    })).toEqual({ name: "أحمد سامي" });
    expect(parseMetaConversationProfile("messenger", "someone-else", {
      data: [{ participants: { data: [{ id: PSID, name: "أحمد سامي" }] } }],
    })).toBeNull();
    expect(parseMetaConversationProfile("messenger", PSID, { data: [{ participants: { data: [{ id: PSID }] } }] })).toBeNull();
  });

  it("maps Instagram conversation participants to a name or @username", () => {
    expect(parseMetaConversationProfile("instagram", "igsid-1", {
      data: [
        { participants: { data: [{ id: "page-1", name: "Assets" }] } },
        { participants: { data: [{ id: "igsid-1", name: "Mona Adel", username: "mona.adel" }] } },
      ],
    })).toEqual({ name: "Mona Adel", username: "mona.adel" });
    expect(parseMetaConversationProfile("instagram", "igsid-2", {
      data: [{ participants: { data: [{ id: "igsid-2", username: "mona.adel" }] } }],
    })).toEqual({ name: "@mona.adel", username: "mona.adel" });
  });
});

describe("Meta profile lookup", () => {
  it("looks up a Messenger PSID through the Page conversations edge", async () => {
    const impl = mockFetch((url) => {
      expect(url).toContain("/me/conversations?fields=");
      expect(url).toContain(`user_id=${PSID}`);
      expect(url).toContain("access_token=page-token-123");
      expect(url).toContain("graph.facebook.com");
      return conversationsResponse({ id: "page-1", name: "Assets real estate" }, { id: PSID, name: "أحمد سامي" });
    });
    await expect(fetchMetaProfile("messenger", PSID, "page-token-123", impl)).resolves.toEqual({ name: "أحمد سامي" });
    expect(impl).toHaveBeenCalledTimes(1);
  });

  it("lists recent Instagram threads without a user_id filter", async () => {
    const impl = mockFetch((url) => {
      expect(url).toContain("/me/conversations?");
      expect(url).toContain("platform=instagram");
      expect(url).not.toContain("user_id=");
      return conversationsResponse({ id: "igsid-1", name: "Mona Adel", username: "mona.adel" });
    });
    await expect(fetchMetaProfile("instagram", "igsid-1", "ig-token", impl)).resolves.toEqual({ name: "Mona Adel", username: "mona.adel" });
    expect(impl).toHaveBeenCalledTimes(1);
  });

  it("falls back to the direct User Profile API when no thread participant matches", async () => {
    const calls: string[] = [];
    const impl = mockFetch((url) => {
      calls.push(url);
      if (url.includes("/me/conversations")) return conversationsResponse({ id: "other", name: "Another Person" });
      expect(url).toContain(`/${PSID}?fields=first_name,last_name`);
      return Response.json({ first_name: "Ahmed", last_name: "Sami" });
    });
    await expect(fetchMetaProfile("messenger", PSID, "page-token-123", impl)).resolves.toEqual({ name: "Ahmed Sami" });
    expect(calls).toHaveLength(3);
    expect(calls[0]).toContain(`user_id=${PSID}`);
    expect(calls[1]).not.toContain("user_id=");
    expect(calls[2]).toContain(`/${PSID}?fields=first_name,last_name`);
  });

  it("returns null when Graph rejects every lookup", async () => {
    const impl = mockFetch(() => Response.json({ error: { message: "Unsupported get request", code: 100 } }, { status: 400 }));
    await expect(fetchMetaProfile("messenger", PSID, "page-token-123", impl)).resolves.toBeNull();
  });
});

describe("Meta profile enrichment", () => {
  it("backfills a placeholder contact name and never overwrites a real name", async () => {
    await seedMessengerContact();
    const fetchMock = vi.fn(async () => conversationsResponse({ id: "page-1", name: "Assets real estate" }, { id: PSID, name: "أحمد سامي" }));
    vi.stubGlobal("fetch", fetchMock);
    const { enrichMetaContactProfile } = await import("@/server/channels/meta/profile");
    const { readStore, transact } = await import("@/server/db/repository");

    const first = await enrichMetaContactProfile("messenger", PSID);
    expect(first).toEqual({ updated: true, name: "أحمد سامي" });
    expect((await readStore()).contacts.find((item) => item.username === PSID)?.name).toBe("أحمد سامي");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const second = await enrichMetaContactProfile("messenger", PSID);
    expect(second).toEqual({ updated: false, name: "أحمد سامي", reason: "already_named" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await transact((store) => {
      const contact = store.contacts.find((item) => item.username === PSID);
      if (contact) contact.name = "اسم من الفريق";
    });
    const third = await enrichMetaContactProfile("messenger", PSID);
    expect(third).toEqual({ updated: false, name: "اسم من الفريق", reason: "already_named" });
    expect((await readStore()).contacts.find((item) => item.username === PSID)?.name).toBe("اسم من الفريق");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports missing channel tokens without calling Meta", async () => {
    const { resetDemoStore, transact } = await import("@/server/db/repository");
    await resetDemoStore();
    await transact((store) => {
      store.contacts.unshift({
        id: "contact-psid", organizationId: store.organization.id, name: "عميل Messenger", username: PSID,
        consentToContact: true, avatarColor: "#79A99E", createdAt: new Date().toISOString(),
      });
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { enrichMetaContactProfile } = await import("@/server/channels/meta/profile");
    await expect(enrichMetaContactProfile("messenger", PSID)).resolves.toEqual({ updated: false, reason: "channel_not_connected" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("backfills the name while ingesting a Messenger webhook message", async () => {
    await seedMessengerContact();
    const fetchMock = vi.fn(async () => conversationsResponse({ id: "page-1", name: "Assets real estate" }, { id: PSID, name: "Mona Adel" }));
    vi.stubGlobal("fetch", fetchMock);
    const { ingestNormalizedIncoming } = await import("@/server/conversations/ingest");
    const { readStore } = await import("@/server/db/repository");
    const result = await ingestNormalizedIncoming({
      provider: "messenger", eventId: "m-1", externalAccountId: "page-1", externalThreadId: PSID,
      externalMessageId: "mid-1", senderId: PSID, senderName: "عميل Messenger", type: "private",
      text: "عايز شقة في التجمع الخامس", sentAt: new Date().toISOString(),
    });
    expect(result.duplicate).toBe(false);
    expect((await readStore()).contacts.find((item) => item.username === PSID)?.name).toBe("Mona Adel");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
