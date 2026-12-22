import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const mocks = vi.hoisted(() => ({
  env: {
    metaCapiDatasetId: "1134165906136665",
    metaCapiAccessToken: "test-token",
    metaCapiApiVersion: "v27.0",
    metaCapiLeadEventSource: "Akarino",
    metaCapiTestEventCode: "",
  },
}));

vi.mock("@/lib/env", () => ({ env: mocks.env }));

describe("Meta CAPI transaction wiring in the repository", () => {
  let directory = "";
  let dataFile = "";
  let transact: typeof import("@/server/db/repository").transact;

  beforeAll(async () => {
    directory = mkdtempSync(path.join(tmpdir(), "akarino-capi-repo-"));
    dataFile = path.join(directory, "store.json");
    process.env.LOCAL_DATA_FILE = dataFile;
    ({ transact } = await import("@/server/db/repository"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(() => {
    delete process.env.LOCAL_DATA_FILE;
    rmSync(directory, { recursive: true, force: true });
  });

  it("flushes the lead-stage event after committing the transaction", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ events_received: 1, fbtrace_id: "trace-repo" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await transact((store) => {
      const lead = store.leads.find((item) => item.id === "lead-mai")!;
      lead.qualification = "won";
      lead.updatedAt = new Date().toISOString();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const persisted = JSON.parse(readFileSync(dataFile, "utf8")) as {
      leads: Array<{ id: string; qualification: string }>;
      secrets: { capiEvents: Array<Record<string, unknown>> };
    };
    expect(persisted.leads.find((lead) => lead.id === "lead-mai")?.qualification).toBe("won");
    expect(persisted.secrets.capiEvents).toHaveLength(1);
    expect(persisted.secrets.capiEvents[0]).toMatchObject({ leadId: "lead-mai", stage: "won", status: "sent", fbtraceId: "trace-repo" });
  });

  it("keeps the lead change committed and records a retryable failure when Meta is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    await expect(transact((store) => {
      const lead = store.leads.find((item) => item.id === "lead-mona")!;
      lead.source = "messenger";
      lead.qualification = "lost";
      lead.updatedAt = new Date().toISOString();
    })).resolves.toBeUndefined();
    const persisted = JSON.parse(readFileSync(dataFile, "utf8")) as {
      leads: Array<{ id: string; qualification: string }>;
      secrets: { capiEvents: Array<Record<string, unknown>> };
    };
    expect(persisted.leads.find((lead) => lead.id === "lead-mona")?.qualification).toBe("lost");
    const failed = persisted.secrets.capiEvents.find((event) => event.leadId === "lead-mona");
    expect(failed).toMatchObject({ stage: "lost", status: "failed", attempts: 1 });
  });
});
