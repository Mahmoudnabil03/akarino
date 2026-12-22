import "server-only";
import { audit, id, now, readStore, transact } from "@/server/db/repository";

export function businessMinutesElapsed(
  start: Date,
  end: Date,
  timezone: string,
  startTime: string,
  endTime: string,
  workdays: number[],
): number {
  if (end <= start) return 0;
  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);
  let minutes = 0;
  const cursor = new Date(start);
  while (cursor < end && minutes < 100_000) {
    cursor.setSeconds(0, 0);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(cursor);
    const weekdayName = parts.find((part) => part.type === "weekday")?.value;
    const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const weekday = weekdayMap[weekdayName ?? ""] ?? -1;
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "-1");
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "-1");
    const clock = hour * 60 + minute;
    if (workdays.includes(weekday) && clock >= startHour * 60 + startMinute && clock < endHour * 60 + endMinute) minutes += 1;
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return minutes;
}

export async function runUnansweredAlerts(): Promise<number> {
  const snapshot = await readStore();
  const sent = snapshot.secrets.unansweredAlerts ?? [];
  const alerted = new Set(sent);
  let created = 0;
  await transact((store) => {
    const hours = store.organization.businessHours;
    for (const message of store.messages) {
      if (message.direction !== "incoming" || message.kind !== "text" || alerted.has(message.id)) continue;
      const conversation = store.conversations.find((item) => item.id === message.conversationId);
      if (!conversation) continue;
      const replied = store.messages.some((item) =>
        item.conversationId === message.conversationId &&
        item.direction === "outgoing" &&
        item.kind === "text" &&
        item.createdAt > message.createdAt,
      );
      if (replied) continue;
      const elapsed = businessMinutesElapsed(
        new Date(message.createdAt),
        new Date(),
        store.organization.timezone,
        hours.start,
        hours.end,
        hours.workdays,
      );
      if (elapsed < 30) continue;
      alerted.add(message.id);
      store.secrets.unansweredAlerts ??= [];
      store.secrets.unansweredAlerts.push(message.id);
      if (conversation.assigneeId) {
        store.notifications.unshift({
          id: id("notice"), organizationId: store.organization.id, userId: conversation.assigneeId,
          title: "عميل ينتظر ردًا منذ ٣٠ دقيقة عمل", detail: "لم تُسجل ردًا على آخر رسالة واردة.",
          kind: "warning", href: `/inbox?conversation=${conversation.id}`, read: false, createdAt: now(),
        });
      }
      store.notifications.unshift({
        id: id("notice"), organizationId: store.organization.id,
        title: "عميل ينتظر ردًا منذ ٣٠ دقيقة عمل", detail: "تنبيه إدارة لمحادثة بلا رد خلال ساعات العمل.",
        kind: "warning", href: `/inbox?conversation=${conversation.id}`, read: false, createdAt: now(),
      });
      audit(store, { actorId: "system", action: "conversation.unanswered_alert", entityType: "message", entityId: message.id, metadata: { conversationId: conversation.id } });
      created += 1;
    }
  });
  return created;
}
