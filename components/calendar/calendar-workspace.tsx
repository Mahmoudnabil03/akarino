"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin, { DateClickArg } from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import arLocale from "@fullcalendar/core/locales/ar";
import type { EventClickArg } from "@fullcalendar/core";
import { CalendarCheck, CalendarDays, Check, Cloud, CloudOff, ExternalLink, Plus, RefreshCw, Save, UserRound, XCircle } from "lucide-react";
import type { AppState, Appointment } from "@/server/db/types";
import { OfficeVisitDrawer } from "./office-visit-drawer";
import { officeInputValue, officeVisitEnd } from "@/lib/office-reminders";
import { retryCalendarSyncAction, saveAppointmentAction, setAppointmentStatusAction } from "@/server/actions/calendar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { appointmentStatusLabels, formatDate, formatNumber, formatTime } from "@/lib/utils";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { useI18n } from "@/components/i18n/i18n-provider";
import enLocale from "@fullcalendar/core/locales/en-gb";

function toLocalInput(value: string): string { const date = new Date(value); const offset = date.getTimezoneOffset(); return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16); }
function defaultStart(): string { const date = new Date(); date.setDate(date.getDate() + 1); date.setHours(14, 0, 0, 0); return toLocalInput(date.toISOString()); }

export function CalendarWorkspace({ state, userId, officeNow, initialOfficeTime, initialOfficeVisitId, initialNewOffice, initialAppointmentId, initialNew, initialContactId, initialConversationId }: { state: AppState; userId: string; officeNow: string; initialOfficeTime?: string; initialOfficeVisitId?: string; initialNewOffice?: boolean; initialAppointmentId?: string; initialNew?: boolean; initialContactId?: string; initialConversationId?: string }) {
  const router = useRouter(); const { toast } = useToast(); const { language } = useI18n(); const calendarRef = useRef<FullCalendar>(null);
  const [agent, setAgent] = useState(userId); const [listing, setListing] = useState("all"); const [type, setType] = useState("all"); const [status, setStatus] = useState("all"); const [sync, setSync] = useState("all");
  const [officeId, setOfficeId] = useState(initialOfficeVisitId || "");
  const [officeOpen, setOfficeOpen] = useState(Boolean(initialOfficeVisitId || initialNewOffice));
  const [officeTime, setOfficeTime] = useState(initialOfficeTime || officeNow);
  const officeVisits = (state.officeVisits || []).filter(visit => (agent === "all" || visit.agentId === agent) && listing === "all" && type === "all" && sync === "all" && (status === "all" || visit.status === status));
  const officeSelected = state.officeVisits?.find(visit => visit.id === officeId);
  function openOffice(id = "") {
    setOfficeId(id);
    setOfficeTime(officeInputValue(new Date(Date.now() + 3600000), state.organization.timezone));
    setOfficeOpen(true);
  }
  const [selected, setSelected] = useState<Appointment | undefined>(state.appointments.find((item) => item.id === initialAppointmentId)); const [drawerOpen, setDrawerOpen] = useState(Boolean(initialAppointmentId || initialNew)); const [saving, setSaving] = useState(false); const [busy, setBusy] = useState("");
  const [startDefault, setStartDefault] = useState(defaultStart());
  const activeListings = state.listings.filter((item) => item.status === "available" || item.id === selected?.listingId);

  useEffect(() => { if (window.innerWidth < 640 && !initialAppointmentId) calendarRef.current?.getApi().changeView("listWeek"); }, [initialAppointmentId]);
  const filtered = useMemo(() => state.appointments.filter((appointment) => {
    const itemListing = state.listings.find((item) => item.id === appointment.listingId);
    if (agent !== "all" && appointment.agentId !== agent) return false;
    if (listing !== "all" && appointment.listingId !== listing) return false;
    if (type !== "all" && itemListing?.type !== type) return false;
    if (status !== "all" && appointment.status !== status) return false;
    if (sync !== "all" && appointment.syncStatus !== sync) return false;
    return true;
  }), [state.appointments, state.listings, agent, listing, type, status, sync]);
  const events = [...filtered.map((appointment) => {
    const contact = state.contacts.find((item) => item.id === appointment.contactId); const itemListing = state.listings.find((item) => item.id === appointment.listingId);
    return { id: appointment.id, title: `${contact?.name || "عميل"} · ${itemListing?.externalId || "وحدة"}`, start: appointment.start, end: appointment.end, className: `fc-event-${appointment.status}`, extendedProps: { appointment } };
  }), ...officeVisits.map(visit => ({
    id: visit.id, title: `${language === "ar" ? "زيارة مكتب" : "Office visit"} · ${state.contacts.find(contact => contact.id === visit.contactId)?.name || (language === "ar" ? "عميل" : "Customer")}`,
    start: visit.start, end: officeVisitEnd(visit), className: `fc-event-${visit.status}`, extendedProps: { officeVisitId: visit.id },
  }))];
  const upcoming = [...filtered].filter((item) => new Date(item.end) >= new Date() && item.status !== "cancelled").sort((a, b) => a.start.localeCompare(b.start)).slice(0, 6);

  function openNew(date?: string) { setSelected(undefined); setStartDefault(date ? toLocalInput(new Date(date).toISOString()) : defaultStart()); setDrawerOpen(true); }
  function openAppointment(appointment: Appointment) { setSelected(appointment); setDrawerOpen(true); }
  async function run(key: string, action: Promise<{ ok: boolean; message: string }>) { setBusy(key); const result = await action; setBusy(""); toast(result.message, !result.ok); if (result.ok) { router.refresh(); if (key === "cancel" || key === "complete") setDrawerOpen(false); } }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); const form = new FormData(event.currentTarget); const contactId = String(form.get("contactId"));
    const conversationId = String(form.get("conversationId") || "") || state.leads.find((lead) => lead.contactId === contactId)?.conversationId;
    const result = await saveAppointmentAction({ contactId, conversationId, listingId: form.get("listingId"), agentId: form.get("agentId"), start: new Date(String(form.get("start"))).toISOString(), end: new Date(String(form.get("end"))).toISOString(), notes: String(form.get("notes") || "") }, selected?.id);
    setSaving(false); toast(result.message, !result.ok); if (result.ok) { setDrawerOpen(false); setSelected(undefined); router.refresh(); }
  }

  return <LocalizedTree><div className="page"><PageHeader title="المعاينات" description="تقويم المعاينات وزيارات المكتب لكل مسؤول. تظهر التذكيرات الصباحية داخل عقارينو." actions={<><Button variant="secondary" onClick={() => openOffice()}><Plus size={16} />زيارة مكتب جديدة</Button><Button onClick={() => openNew()}><Plus size={16} />معاينة جديدة</Button></>} />
    <div className="filter-bar"><select className="field" value={agent} onChange={(event) => setAgent(event.target.value)}><option value="all">كل المسؤولين</option>{state.users.filter((item) => item.active).map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select><select className="field" value={listing} onChange={(event) => setListing(event.target.value)}><option value="all">كل الوحدات</option>{state.listings.map((item) => <option key={item.id} value={item.id}>{item.externalId} — {item.neighborhood}</option>)}</select><select className="field" value={type} onChange={(event) => setType(event.target.value)}><option value="all">إيجار وبيع</option><option value="rent">إيجار</option><option value="sale">بيع</option></select><select className="field" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">كل حالات المعاينة</option>{Object.entries(appointmentStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><select className="field" value={sync} onChange={(event) => setSync(event.target.value)}><option value="all">كل حالات المزامنة</option><option value="synced">متزامنة</option><option value="pending">قيد المزامنة</option><option value="not_connected">محلية فقط</option><option value="failed">فشل المزامنة</option><option value="conflict">تعارض</option></select><Badge tone="green"><CalendarCheck size={13} />{formatNumber(filtered.length)} معاينة</Badge></div>
    <section className="surface mb-5">
      <div className="panel-header flex flex-wrap items-center gap-3">
        <div className="flex-1"><h2>زيارات المكتب اليوم</h2><p className="mt-1 text-xs text-muted">التذكير الصباحي للمسؤول عند {state.organization.businessHours.start} بتوقيت المكتب.</p></div>
        <div className="flex gap-2"><Button size="sm" variant={agent === userId ? "primary" : "secondary"} onClick={() => setAgent(userId)}>تقويمي</Button><Button size="sm" variant={agent === "all" ? "primary" : "secondary"} onClick={() => setAgent("all")}>تقويم الفريق</Button></div>
      </div>
      <div className="p-4">{officeVisits.filter(visit => officeInputValue(new Date(visit.start), state.organization.timezone).slice(0, 10) === officeNow.slice(0, 10)).sort((a, b) => a.start.localeCompare(b.start)).map(visit =>
        <button key={visit.id} onClick={() => openOffice(visit.id)} className="mb-2 flex w-full flex-wrap items-center gap-3 rounded border border-line p-3 text-start">
          <CalendarDays size={18} className="text-accent" /><span className="flex-1 text-sm font-semibold">{state.contacts.find(contact => contact.id === visit.contactId)?.name || "عميل"}</span>
          <span className="text-xs text-muted">{officeInputValue(new Date(visit.start), state.organization.timezone).slice(11)} · {state.users.find(user => user.id === visit.agentId)?.name}</span>
          <Badge>{visit.status === "confirmed" ? "مؤكدة" : visit.status === "completed" ? "تمت" : "ملغاة"}</Badge>
        </button>)}
        {!officeVisits.some(visit => officeInputValue(new Date(visit.start), state.organization.timezone).slice(0, 10) === officeNow.slice(0, 10)) && <p className="text-sm text-muted">لا توجد زيارات مكتب اليوم لهذا العرض.</p>}
      </div>
    </section>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="calendar-shell min-w-0"><FullCalendar ref={calendarRef} plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin]} initialView="dayGridMonth" locale={language === "ar" ? arLocale : enLocale} direction={language === "ar" ? "rtl" : "ltr"} firstDay={6} weekends headerToolbar={{ start: "prev,next today", center: "title", end: "dayGridMonth,timeGridWeek,timeGridDay,listWeek" }} buttonText={language === "ar" ? { today: "اليوم", month: "شهر", week: "أسبوع", day: "يوم", list: "أجندة" } : { today: "Today", month: "Month", week: "Week", day: "Day", list: "Agenda" }} events={events} height="auto" aspectRatio={1.55} slotMinTime="08:00:00" slotMaxTime="22:00:00" allDaySlot={false} nowIndicator eventClick={(info: EventClickArg) => { const officeId = info.event.extendedProps.officeVisitId as string | undefined; if (officeId) openOffice(officeId); else openAppointment(info.event.extendedProps.appointment as Appointment); }} dateClick={(info: DateClickArg) => openNew(info.dateStr)} eventTimeFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }} noEventsText="لا توجد معاينات بهذه المرشحات" /></div>
      <aside className="surface h-fit"><div className="panel-header"><div><h2>الأقرب أولًا</h2><p className="mt-1 text-xs text-muted">حسب المرشحات الحالية</p></div><CalendarDays size={19} className="text-accent" /></div><div className="p-4">{upcoming.map((appointment) => { const contact = state.contacts.find((item) => item.id === appointment.contactId); const itemListing = state.listings.find((item) => item.id === appointment.listingId); const itemAgent = state.users.find((item) => item.id === appointment.agentId); return <button key={appointment.id} onClick={() => openAppointment(appointment)} className="mb-3 w-full border-b border-line pb-3 text-start last:border-0"><div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-sm font-semibold" title={contact?.name}>{contact?.name}</span><Badge tone={appointment.status === "confirmed" ? "green" : "amber"} className="flex-none">{appointmentStatusLabels[appointment.status]}</Badge></div><p className="mt-1 text-xs text-muted">{formatDate(appointment.start, { weekday: "short", day: "numeric", month: "short" })} · {formatTime(appointment.start)}</p><p className="mt-1 text-xs">{itemListing?.externalId} · {itemListing?.neighborhood}</p><div className="mt-2 flex items-center justify-between text-[11px] text-muted"><span>{itemAgent?.name}</span><span className="flex items-center gap-1">{appointment.syncStatus === "synced" ? <Cloud size={12} /> : <CloudOff size={12} />}{appointment.syncStatus === "synced" ? "متزامنة" : "محلية"}</span></div></button>; })}{!upcoming.length && <p className="py-8 text-center text-sm text-muted">لا معاينات قادمة.</p>}</div></aside>
    </div>
    <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-lagoon" />مؤكدة</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amber" />مقترحة</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-blue" />تمت</span><span className="ms-auto">{`التوقيت: ${state.organization.timezone} · ساعات العمل ${state.organization.businessHours.start}–${state.organization.businessHours.end}`}</span></div>

    <OfficeVisitDrawer key={`${officeId}-${officeOpen}`} state={state} visit={officeSelected} open={officeOpen} onOpenChange={setOfficeOpen} userId={agent === "all" ? userId : agent} contactId={initialContactId} conversationId={initialConversationId} initialTime={officeTime} />
    <Drawer open={drawerOpen} onOpenChange={setDrawerOpen} title={selected ? "تفاصيل المعاينة" : "معاينة جديدة"} description={selected ? "راجع العميل والوحدة والمسؤول والمزامنة أو عدّل الموعد." : "سيعاد فحص تعارض المسؤول والوحدة وتقويم Google قبل التأكيد."} footer={<>{selected && selected.status !== "cancelled" && <Button variant="danger" onClick={() => run("cancel", setAppointmentStatusAction(selected.id, "cancelled"))} loading={busy === "cancel"}><XCircle size={15} />إلغاء المعاينة</Button>}<span className="flex-1" /><Button variant="secondary" onClick={() => setDrawerOpen(false)}>إغلاق</Button>{(!selected || !["cancelled", "completed"].includes(selected.status)) && <Button type="submit" form="appointment-form" loading={saving}><Save size={16} />{selected ? "حفظ وإعادة الجدولة" : "تأكيد المعاينة"}</Button>}</>}>
      {selected && <div className="mb-5 rounded-md border border-line bg-surface-2 p-4"><div className="flex items-center gap-2"><h3>حالة المعاينة</h3><Badge tone={selected.status === "confirmed" ? "green" : selected.status === "cancelled" ? "red" : "amber"}>{appointmentStatusLabels[selected.status]}</Badge></div><div className="mt-3 flex items-start gap-2 text-xs"><Cloud size={16} className={selected.syncStatus === "synced" ? "text-accent" : "text-amber"} /><div className="flex-1"><p className="font-semibold">{selected.syncStatus === "synced" ? "متزامنة مع Google Calendar" : selected.syncStatus === "not_connected" ? "محفوظة في عقارينو فقط" : selected.syncStatus === "conflict" ? "تعارض في تقويم Google" : selected.syncStatus === "failed" ? "فشلت المزامنة" : "قيد المزامنة"}</p>{selected.syncError && <p className="mt-1 leading-5 text-danger">{selected.syncError}</p>}{selected.googleEventId && <p className="mt-1 text-muted" dir="ltr">Event: {selected.googleEventId}</p>}</div>{["failed", "conflict", "not_connected"].includes(selected.syncStatus) && <Button size="sm" variant="secondary" onClick={() => run("sync", retryCalendarSyncAction(selected.id))} loading={busy === "sync"}><RefreshCw size={13} />مزامنة</Button>}</div>{selected.status === "confirmed" && new Date(selected.end) < new Date() && <Button className="mt-3" variant="secondary" size="sm" onClick={() => run("complete", setAppointmentStatusAction(selected.id, "completed"))} loading={busy === "complete"}><Check size={14} />تسجيل أن المعاينة تمت</Button>}{selected.conversationId && <a href={`/inbox?conversation=${selected.conversationId}`} className="link mt-3 inline-flex items-center gap-1 text-xs">فتح محادثة العميل<ExternalLink size={12} /></a>}</div>}
      <form id="appointment-form" onSubmit={save} key={selected?.id || `new-${startDefault}`} className="space-y-4"><input type="hidden" name="conversationId" value={selected?.conversationId || initialConversationId || ""} />
        <div><label className="field-label">العميل *</label><select name="contactId" className="field" defaultValue={selected?.contactId || initialContactId} required><option value="" disabled>اختر العميل</option>{state.contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name} — {contact.username}</option>)}</select></div>
        <div><label className="field-label">الوحدة *</label><select name="listingId" className="field" defaultValue={selected?.listingId} required><option value="" disabled>اختر وحدة متاحة</option>{activeListings.map((item) => <option key={item.id} value={item.id}>{item.externalId} — {item.title}</option>)}</select></div>
        <div><label className="field-label">مسؤول المعاينة *</label><select name="agentId" className="field" defaultValue={selected?.agentId || state.users.find((user) => user.role === "agent")?.id} required>{state.users.filter((user) => user.active).map((user) => <option key={user.id} value={user.id}>{user.name} — {user.title}</option>)}</select></div>
        <div className="grid grid-cols-2 gap-3"><div><label className="field-label">البداية *</label><input name="start" type="datetime-local" className="field" defaultValue={selected ? toLocalInput(selected.start) : startDefault} required /></div><div><label className="field-label">النهاية *</label><input name="end" type="datetime-local" className="field" defaultValue={selected ? toLocalInput(selected.end) : toLocalInput(new Date(new Date(startDefault).getTime() + 45 * 60000).toISOString())} required /></div></div><p className="-mt-2 text-xs text-muted">التوقيت {state.organization.timezone} · المدة المسموحة ١٥ دقيقة إلى ٤ ساعات.</p>
        <div><label className="field-label">ملاحظات داخلية</label><textarea name="notes" className="field" defaultValue={selected?.notes} placeholder="تعليمات الوصول أو ملاحظات للفريق" /></div>
        <div className="flex items-start gap-2 rounded bg-pale p-3 text-xs leading-6 text-ink-soft"><UserRound size={16} className="mt-1 flex-none" />تأكيد المعاينة هنا إجراء بشري. الوكيل يستطيع اقتراح موعد في المسودة لكنه لا يحجز نهائيًا من تلقاء نفسه.</div>
      </form>
    </Drawer>
  </div></LocalizedTree>;
}
