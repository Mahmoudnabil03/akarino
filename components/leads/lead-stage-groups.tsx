"use client";

import { CalendarDays, Clock3 } from "lucide-react";
import type { AppState, Lead } from "@/server/db/types";
import { groupLeadStages, leadStageNames } from "@/lib/lead-stage-summary";
import { formatNumber } from "@/lib/utils";
import { useI18n } from "@/components/i18n/i18n-provider";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { localizedInitial } from "@/lib/i18n/translate";
import { Badge } from "@/components/ui/badge";

export function LeadStageGroups({ leads, state, asOf, stage, onSelect }: {
  leads: Lead[]; state: AppState; asOf: string; stage: string; onSelect: (id: string) => void;
}) {
  const { language } = useI18n();
  const formatter = new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", {
    timeZone: state.organization.timezone, dateStyle: "medium", timeStyle: "short",
  });
  const groups = groupLeadStages(leads, state, asOf);
  return <LocalizedTree><div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
    {groups.filter(group => stage === "all" || group.stage === stage).map(group => <section key={group.stage} className="surface min-w-0">
      <div className="panel-header"><h2>{leadStageNames[group.stage]}</h2><Badge>{formatNumber(group.leads.length)}</Badge></div>
      <div className="space-y-2 p-3">
        {group.leads.map(({ lead, lastActivity, nextAppointment, nextKind }) => {
          const contact = state.contacts.find(item => item.id === lead.contactId);
          const agent = state.users.find(item => item.id === lead.assigneeId);
          return <button key={lead.id} type="button" onClick={() => onSelect(lead.id)} className="w-full rounded border border-line p-3 text-start hover:bg-surface-2">
            <div className="flex items-center gap-3"><span className="avatar">{localizedInitial(contact?.name, language, contact?.username)}</span><div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold" data-translate-exact>{contact?.name || "عميل"}</p>
              <p className="text-xs text-muted">{agent ? <span data-translate-exact>{agent.name}</span> : "غير مسند"}</p>
            </div></div>
            <div className="mt-3 space-y-2 text-xs text-muted">
              <p className="flex items-start gap-2"><Clock3 size={14} className="flex-none" /><span>{`آخر نشاط · ${lastActivity ? formatter.format(new Date(lastActivity)) : "غير متاح"}`}</span></p>
              <p className="flex items-start gap-2"><CalendarDays size={14} className="flex-none" /><span>{nextAppointment
                ? <>{nextKind === "office" ? "زيارة المكتب" : "المعاينة القادمة"} · {formatter.format(new Date(nextAppointment))}</>
                : "لا يوجد موعد قادم"}</span></p>
            </div>
          </button>;
        })}
        {!group.leads.length && <p className="p-3 text-xs text-muted">لا يوجد عملاء في هذه المرحلة.</p>}
      </div>
    </section>)}
  </div></LocalizedTree>;
}
