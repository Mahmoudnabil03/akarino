import { NextRequest, NextResponse } from "next/server";
import { internalUnauthorized, isInternalAuthorized } from "@/server/auth/internal";
import { audit, id, now, transact } from "@/server/db/repository";

export const dynamic = "force-dynamic";

type DlqAlertBody = {
  count?: number;
  messages?: Array<{ provider?: string; receivedAt?: string; attempts?: number }>;
};

// Webhook messages that exhausted every Queue retry land in akarino-webhooks-dlq and the jobs
// Worker forwards a summary here. Admins get an in-app notification plus an audit entry so dead
// letters are never silent. No customer payload is included — only counts and metadata.
export async function POST(request: NextRequest) {
  if (!isInternalAuthorized(request)) return internalUnauthorized();
  let body: DlqAlertBody;
  try { body = await request.json() as DlqAlertBody; } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const count = Math.max(1, body.count ?? body.messages?.length ?? 1);
  const sample = body.messages?.[0];
  const detail = sample
    ? `${count} رسالة ويبهوك استنفدت كل محاولات إعادة المعالجة (${sample.provider || "meta"} · آخر استلام ${sample.receivedAt || "غير محدد"}). راجع سجلات الـ Worker وسجل أحداث الويبهوك.`
    : `${count} رسالة ويبهوك استنفدت كل محاولات إعادة المعالجة. راجع سجلات الـ Worker وسجل أحداث الويبهوك.`;
  await transact((store) => {
    store.notifications.unshift({
      id: id("notice"),
      organizationId: store.organization.id,
      title: "فشل نهائي في معالجة ويبهوك",
      detail,
      kind: "warning",
      href: "/today",
      read: false,
      createdAt: now(),
    });
    // Keep the notification list bounded; repeated dead letters must not grow it forever.
    store.notifications = store.notifications.slice(0, 500);
    audit(store, { actorId: "system", action: "jobs.dead_letter_alert", entityType: "queue", entityId: "akarino-webhooks-dlq", metadata: { count, provider: sample?.provider || "unknown" } });
  });
  return NextResponse.json({ ok: true, notified: count });
}