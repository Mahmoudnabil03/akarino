import "server-only";
import { buildOfficeMorningReminders } from "@/lib/office-reminders";
import { getOfficeDay } from "@/lib/office-time";
import { readStore, transact } from "@/server/db/repository";
import type { StoreData } from "@/server/db/types";

function reminderDetail(store: StoreData, visitIds: string[]): string {
  return visitIds.map(visitId => {
    const visit = store.officeVisits?.find(item => item.id === visitId);
    const contact = store.contacts.find(item => item.id === visit?.contactId);
    const time = visit ? new Intl.DateTimeFormat("ar-EG", { timeZone: store.organization.timezone, hour: "numeric", minute: "2-digit" }).format(new Date(visit.start)) : "";
    return `${contact?.name || "عميل"} · ${time}`;
  }).join(" | ");
}

export async function sendOfficeMorningReminders(now = new Date()): Promise<number> {
  const snapshot = await readStore();
  const groups = buildOfficeMorningReminders(snapshot.officeVisits || [], now, snapshot.organization.timezone, snapshot.organization.businessHours.start);
  const date = getOfficeDay(now, snapshot.organization.timezone).dateKey;
  const desiredIds = new Set(groups.map(group => `office-morning-${group.agentId}-${group.date}`));
  const obsolete = (id: string) => id.startsWith("office-morning-") && id.endsWith(`-${date}`) && !desiredIds.has(id);
  if (!snapshot.notifications.some(item => obsolete(item.id)) && groups.every(group => snapshot.notifications.some(item =>
    item.id === `office-morning-${group.agentId}-${group.date}` && item.detail === reminderDetail(snapshot, group.visitIds)))) return 0;
  return transact(store => {
    const current = buildOfficeMorningReminders(store.officeVisits || [], now, store.organization.timezone, store.organization.businessHours.start);
    const currentIds = new Set(current.map(group => `office-morning-${group.agentId}-${group.date}`));
    store.notifications = store.notifications.filter(item => !(item.id.startsWith("office-morning-") && item.id.endsWith(`-${date}`) && !currentIds.has(item.id)));
    let sent = 0;
    for (const group of current) {
      if (!store.users.some(user => user.id === group.agentId && user.active)) continue;
      const id = `office-morning-${group.agentId}-${group.date}`;
      const detail = reminderDetail(store, group.visitIds);
      const existing = store.notifications.find(item => item.id === id);
      if (existing?.detail === detail) continue;
      const notification = {
        id, organizationId: store.organization.id, userId: group.agentId,
        title: "زيارات المكتب اليوم", detail, kind: "appointment" as const,
        href: "/calendar?view=mine", read: false, createdAt: now.toISOString(),
      };
      if (existing) Object.assign(existing, notification);
      else store.notifications.unshift(notification);
      sent++;
    }
    return sent;
  });
}
