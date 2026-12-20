import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { parseMetaSignedRequest } from "@/server/channels/meta";
import { audit, transact } from "@/server/db/repository";

export const dynamic = "force-dynamic";

// Meta data-deletion / deauthorize callback (App Review requirement).
// Verifies the signed_request against META_APP_SECRET, then disconnects and removes the stored
// tokens of any Meta connection authorized by that Facebook user, and records the request in the
// audit log. End-customer data belongs to the organization (the controller) and is managed with
// the in-app export/deletion tools described in the privacy policy.
export async function POST(request: NextRequest) {
  let signedRequest = "";
  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const body = await request.json() as { signed_request?: string };
      signedRequest = String(body.signed_request || "");
    } else {
      const form = await request.formData();
      signedRequest = String(form.get("signed_request") || "");
    }
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const parsed = parseMetaSignedRequest(signedRequest);
  if (!parsed) return NextResponse.json({ error: "Invalid signed_request" }, { status: 401 });
  const fbUserId = parsed.userId;
  const result = await transact((store) => {
    let disconnected = 0;
    for (const [channelId, secret] of Object.entries(store.secrets.meta)) {
      if (secret.connectedByFbUserId === fbUserId) {
        delete store.secrets.meta[channelId];
        const channel = store.channels.find((item) => item.id === channelId);
        if (channel) {
          channel.status = "disconnected";
          channel.detail = "فُصلت القناة تلقائيًا بعد طلب حذف بيانات من منصة Meta.";
          disconnected += 1;
        }
      }
    }
    const fingerprint = createHash("sha256").update(fbUserId).digest("hex").slice(0, 16);
    audit(store, { actorId: "system", action: "meta.data_deletion_requested", entityType: "organization", entityId: store.organization.id, metadata: { fbUserFingerprint: fingerprint, disconnectedChannels: disconnected } });
    return { disconnected };
  });
  console.log("Meta data-deletion callback processed", JSON.stringify({ disconnected: result.disconnected }));
  return NextResponse.json({ status: "processed", connections_removed: result.disconnected });
}
