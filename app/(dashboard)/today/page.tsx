import Link from "next/link";
import { ArrowLeft, Building2, CalendarDays, CheckCircle2, CircleAlert, CircleDashed, ClipboardCheck, Inbox, ShieldCheck, Sparkles, TrendingUp, UserPlus } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { Badge } from "@/components/ui/badge";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { PageHeader } from "@/components/ui/page-header";
import { followUpStatus, formatMoney, formatNumber, formatTime, intentLabels, providerLabels, relativeTime } from "@/lib/utils";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { runWithLanguage } from "@/lib/i18n/server-language";
import { getLanguage } from "@/lib/i18n/language";
import { getOfficeDay, isSameOfficeDay } from "@/lib/office-time";
import { DevelopmentNews } from "@/components/today/development-news";
import { localizedInitial } from "@/lib/i18n/translate";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata = { title: "اليوم" };

export default async function TodayPage() {
  const user = await requireUser();
  const state = await getAppState(user);
  const pending = state.drafts.filter((draft) => draft.status === "pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const now = new Date();
  const timeZone = state.organization.timezone;
  const officeDay = getOfficeDay(now, timeZone);
  const appointments = state.appointments.filter((item) => isSameOfficeDay(item.start, now, timeZone) && item.status !== "cancelled").sort((a, b) => a.start.localeCompare(b.start));
  const unread = state.conversations.reduce((sum, item) => sum + item.unread, 0);
  const qualified = state.leads.filter((lead) => ["qualified", "viewing"].includes(lead.qualification));
  const viewingStage = qualified.filter((lead) => lead.qualification === "viewing").length;
  const followUps = state.leads.filter((lead) => followUpStatus(lead.followUpAt, now) !== "none").sort((a, b) => (a.followUpAt || "").localeCompare(b.followUpAt || ""));
  const warnings = state.channels.filter((channel) => ["attention", "disconnected"].includes(channel.status) && channel.provider !== "tiktok");
  const failures = state.drafts.filter((draft) => draft.status === "failed");
  // Admin focus: leads nobody owns yet. Only admins see unassigned records (scopeState).
  const unassignedLeads = state.leads.filter((lead) => !lead.assigneeId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const availableUnits = state.listings.filter((item) => item.status === "available").length;
  const hasConnectedChannel = state.channels.some((channel) => channel.status === "connected");
  const hasActiveAgent = state.users.some((member) => member.active && member.role === "agent");
  const isEmptyWorkspace = state.listings.length === 0 && state.conversations.length === 0;
  const language = await getLanguage();
  const greeting = language === "en" ? (officeDay.period === "morning" ? "Good morning" : "Good evening") : (officeDay.period === "morning" ? "صباح الخير" : "مساء الخير");
  const dateLabel = new Intl.DateTimeFormat(language === "en" ? "en-EG" : "ar-EG", { timeZone, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const latestListing = [...state.listings].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const setupItems = [
    { label: "إضافة وحدات", done: state.listings.length > 0, href: "/inventory" },
    { label: "ربط قناة", done: hasConnectedChannel, href: "/settings?tab=integrations" },
    { label: "إضافة أعضاء الفريق", done: hasActiveAgent, href: "/settings?tab=team" },
    { label: "إسناد العملاء", done: unassignedLeads.length === 0, href: "/leads?assignment=unassigned" },
  ];
  return runWithLanguage(language, () => <ServerLocalized><div className="page">
    <PageHeader title={`${greeting}${language === "en" ? ", " : "، "}${user.name}`} description={`${dateLabel} · ${language === "en" ? "Your office priorities today." : "هذه أولويات مكتبك الآن."}`} actions={<>{user.role === "admin" && <Link href="/leads?assignment=unassigned" className="btn btn-primary"><UserPlus size={17} />إسناد العملاء{unassignedLeads.length > 0 && <span className="rounded-full bg-on-brand/20 px-2 py-0.5 text-xs tabular">{formatNumber(unassignedLeads.length)}</span>}</Link>}<Link href="/review" className={user.role === "admin" ? "btn btn-secondary" : "btn btn-primary"}><ClipboardCheck size={17} />مراجعة الردود{pending.length > 0 && <span className={user.role === "admin" ? "rounded-full bg-surface-3 px-2 py-0.5 text-xs tabular" : "rounded-full bg-on-brand/20 px-2 py-0.5 text-xs tabular"}>{formatNumber(pending.length)}</span>}</Link></>} />

    {isEmptyWorkspace && <section className="surface mb-6" aria-label="إعداد مساحة العمل">
      <div className="panel-header"><div><h2>ابدأ بإعداد مساحة العمل</h2><p className="mt-1 text-xs text-muted">أكمل هذه الخطوات لتجهيز مساحة العمل.</p></div></div>
      <div className="grid gap-3 p-5 sm:grid-cols-2">
        {setupItems.map((item) => <div key={item.label} className="flex items-center gap-3 rounded-md border border-line p-3">
          {item.done ? <CheckCircle2 size={18} className="flex-none text-accent" aria-label="مكتملة" /> : <CircleDashed size={18} className="flex-none text-amber" aria-label="لم تكتمل" />}
          <span className="min-w-0 flex-1 text-sm">{item.label}</span>
          <Link href={item.href} className="btn btn-secondary btn-sm">فتح</Link>
        </div>)}
      </div>
    </section>}

    <section className="surface mb-2 grid grid-cols-2 gap-px bg-line lg:grid-cols-4" aria-label="ملخص العمل">
      {[ 
        { label: "بانتظار المراجعة", value: pending.length, note: "كل الردود تحت إشرافك", icon: ClipboardCheck, href: "/review", tone: "text-amber" },
        { label: "رسائل غير مقروءة", value: unread, note: `${state.conversations.filter((item) => item.unread > 0).length} محادثات مفتوحة`, icon: Inbox, href: "/inbox", tone: "text-accent" },
        { label: "معاينات اليوم", value: appointments.length, note: appointments[0] ? `التالية ${formatTime(appointments[0].start, timeZone)}` : "لا مواعيد اليوم", icon: CalendarDays, href: "/calendar", tone: "text-blue" },
        { label: "عملاء مؤهلون", value: qualified.length, note: viewingStage > 0 ? `${formatNumber(viewingStage)} في مرحلة المعاينة` : "لم تصل إلى المعاينة بعد", icon: TrendingUp, href: "/leads", tone: "text-accent" },
      ].map((metric) => <Link href={metric.href} key={metric.label} className="relative min-w-0 bg-surface p-4 transition hover:bg-surface-2 sm:p-5">
        <div className="flex items-center justify-between"><span className="text-sm text-muted">{metric.label}</span><metric.icon size={18} className={metric.tone} /></div><p className="tabular mt-3 font-display text-[30px] font-semibold leading-none">{formatNumber(metric.value)}</p><p className="mt-2 text-xs text-muted">{metric.note}</p>
      </Link>)}
    </section>
    {state.listings.length > 0 && <div className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <Building2 size={14} className="text-accent" />
      <Link href="/inventory" className="link">{`${formatNumber(availableUnits)} وحدات متاحة الآن`}</Link>
      {latestListing && <span>· {language === "en" ? "Inventory last updated" : "آخر تحديث للمخزون"} {relativeTime(latestListing.updatedAt)}</span>}
      <span className="max-lg:hidden">· {language === "en" ? "Recommendations are read from the database on every reply." : "التوصيات تُقرأ من قاعدة البيانات وقت كل رد."}</span>
    </div>}

    {user.role === "admin" && unassignedLeads.length > 0 && <section className="surface mb-6" aria-label="عملاء بانتظار الإسناد">
      <div className="panel-header"><div><h2>عملاء بانتظار الإسناد</h2><p className="mt-1 text-xs text-muted">هذه العملاء لا يرونها سوى المدير حتى إسنادها.</p></div><div className="flex items-center gap-3"><Badge tone="amber">{formatNumber(unassignedLeads.length)}</Badge><Link href="/leads?assignment=unassigned" className="link text-sm">عرض الكل</Link></div></div>
      <div className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-3">
        {unassignedLeads.slice(0, 6).map((lead) => { const contact = state.contacts.find((item) => item.id === lead.contactId); return <Link href={`/leads?lead=${lead.id}`} key={lead.id} className="group flex items-center gap-3 bg-surface p-4 transition hover:bg-surface-2">
          <span className="avatar">{localizedInitial(contact?.name, language, contact?.username)}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{contact?.name}</span><span className="mt-0.5 flex items-center gap-1 text-xs text-muted"><ChannelIcon provider={lead.source} size={13} />{providerLabels[lead.source]} · {relativeTime(lead.updatedAt)}</span></span>
          <ArrowLeft size={15} className="flex-none text-muted transition group-hover:text-accent" />
        </Link>; })}
      </div>
    </section>}

    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,.75fr)]">
      <section className="surface min-w-0">
        <div className="panel-header"><div><h2>طابور المراجعة</h2><p className="mt-1 text-xs text-muted">مرتّب بالأقدم ونافذة الرد الأكثر إلحاحًا</p></div><div className="flex items-center gap-3">{pending.length > 0 && <Badge tone="amber">{relativeTime(pending[0].createdAt)}</Badge>}<Link href="/review" className="link text-sm">عرض الكل</Link></div></div>
        <div>{pending.slice(0, 5).map((draft) => {
          const conversation = state.conversations.find((item) => item.id === draft.conversationId)!;
          const contact = state.contacts.find((item) => item.id === conversation.contactId);
          const message = state.messages.find((item) => item.id === draft.sourceMessageId);
          return <div key={draft.id} className="group flex gap-3 border-b border-line p-4 last:border-0 hover:bg-surface-2 sm:gap-4 sm:px-5">
            <span className="avatar mt-0.5" style={{ background: contact?.avatarColor + "33", color: "var(--ink-soft)" }}>{localizedInitial(contact?.name, language, contact?.username)}</span>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm">{contact?.name}</h3><span className="inline-flex items-center gap-1 text-xs text-muted"><ChannelIcon provider={conversation.provider} size={14} />{providerLabels[conversation.provider]}</span><Badge tone={conversation.type === "comment" ? "blue" : "neutral"}>{conversation.type === "comment" ? "تعليق عام" : "رسالة خاصة"}</Badge></div>
              <p className="mt-2 truncate text-sm text-ink-soft">{message?.text}</p><div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted"><span>{intentLabels[draft.intent] || draft.intent}</span><span>{`ثقة ${formatNumber(Math.round(draft.confidence * 100))}٪`}</span><span className="text-amber">{relativeTime(draft.createdAt)}</span></div></div>
            <Link href={`/review?draft=${draft.id}`} className="btn btn-secondary btn-sm self-center">مراجعة</Link>
          </div>;
        })}{!pending.length && <div className="empty-state"><ShieldCheck size={35} /><h3>الطابور مكتمل</h3><p>لا توجد مسودات معلقة. جرّب رسالة عميل جديدة من صندوق الوارد.</p></div>}</div>
      </section>

      <section className="surface">
        <div className="panel-header"><div><h2>خط اليوم</h2><p className="mt-1 text-xs text-muted">المعاينات حسب توقيت المكتب</p></div><Link href="/calendar" className="icon-btn" aria-label="فتح التقويم"><CalendarDays size={18} /></Link></div>
        <div className="p-5">{appointments.map((appointment, index) => {
          const listing = state.listings.find((item) => item.id === appointment.listingId); const contact = state.contacts.find((item) => item.id === appointment.contactId); const agent = state.users.find((item) => item.id === appointment.agentId);
          return <Link href={`/calendar?appointment=${appointment.id}`} key={appointment.id} className="group relative flex gap-4 pb-6 last:pb-0"><div className="w-14 flex-none pt-0.5 text-xs font-semibold tabular">{formatTime(appointment.start, timeZone)}</div><div className="relative flex w-4 justify-center"><span className={`z-10 mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface ring-1 ${appointment.status === "confirmed" ? "bg-lagoon ring-lagoon" : "bg-amber ring-amber"}`} />{index < appointments.length - 1 && <span className="absolute top-4 h-full w-px bg-line" />}</div><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h3 className="truncate text-sm">{contact?.name}</h3><Badge tone={appointment.status === "confirmed" ? "green" : "amber"}>{appointment.status === "confirmed" ? "مؤكدة" : "مقترحة"}</Badge></div><p className="mt-1 text-sm text-ink-soft">{listing?.externalId} · {listing?.neighborhood}</p><p className="mt-1 text-xs text-muted">{agent?.name}</p></div></Link>;
        })}{!appointments.length && <div className="empty-state px-2"><CalendarDays size={32} /><p>لا معاينات مسجلة اليوم.</p><Link href="/calendar?new=true" className="btn btn-secondary btn-sm mt-4">إضافة معاينة</Link></div>}</div>
      </section>
    </div>

    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <section className="surface"><div className="panel-header"><h2>العملاء الجدد والمؤهلون</h2><Link href="/leads" className="link text-sm">إدارة العملاء</Link></div><div>{qualified.slice(0, 4).map((lead) => { const contact = state.contacts.find((item) => item.id === lead.contactId); const agent = state.users.find((item) => item.id === lead.assigneeId); return <Link href={`/leads?lead=${lead.id}`} key={lead.id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-0 hover:bg-surface-2"><span className="avatar">{localizedInitial(contact?.name, language, contact?.username)}</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{contact?.name}</p><p className="truncate text-xs text-muted">{lead.intent === "rent" ? "إيجار" : "بيع"} · {lead.preferredAreas.join("، ") || "المنطقة غير محددة"}</p></div><div className="text-left"><p className="text-sm font-semibold tabular">{lead.budgetMax ? formatMoney(lead.budgetMax, "EGP", true) : "—"}</p><p className="text-xs text-muted">{agent?.name}</p></div></Link>; })}</div>{followUps.length > 0 && <div className="border-t border-line p-4"><h3 className="mb-2 text-xs font-semibold">متابعات مستحقة</h3>{followUps.slice(0, 5).map((lead) => { const contact = state.contacts.find((item) => item.id === lead.contactId); const status = followUpStatus(lead.followUpAt, now); return <Link key={lead.id} href={`/leads?lead=${lead.id}`} className="flex items-center justify-between border-b border-line py-2 text-xs last:border-0"><span>{contact?.name}</span><Badge tone={status === "overdue" ? "red" : "amber"}>{status === "overdue" ? "متأخرة" : "مستحقة"}</Badge></Link>; })}</div>}</section>
      <section className="surface"><div className="panel-header"><h2>صحة النظام والتكاملات</h2><Link href="/settings?tab=integrations" className="link text-sm">إدارة الاتصالات</Link></div><div className="p-5">
        {failures.length > 0 && <Link href="/review?status=failed" className="mb-3 flex items-center gap-3 border border-danger-line bg-danger-pale p-3 text-danger"><CircleAlert size={18} /><span className="flex-1 text-sm">{`${formatNumber(failures.length)} محاولات إرسال تحتاج تدخلًا`}</span><ArrowLeft size={16} /></Link>}
        {warnings.slice(0, 3).map((channel) => <Link href="/settings?tab=integrations" key={channel.id} className="flex items-center gap-3 border-b border-line py-3 last:border-0"><span className="text-muted"><ChannelIcon provider={channel.provider} size={18} /></span><div className="flex-1"><p className="text-sm font-semibold">{channel.accountName}</p><p className="text-xs text-muted">{channel.detail}</p></div><Badge tone={channel.status === "attention" ? "amber" : "neutral"}>{channel.status === "attention" ? "يحتاج إجراء" : "غير متصل"}</Badge></Link>)}
        {user.role === "admin" && env.isDemo && <div className="mt-3 flex items-center gap-3 rounded-md bg-pale p-3"><Sparkles size={18} className="text-accent" /><p className="flex-1 text-xs text-ink-soft">المحاكي يعمل بكامل الوظائف. الإرسال الحقيقي يتطلب بيانات اعتماد القنوات.</p><Badge tone="green">جاهز</Badge></div>}
      </div></section>
    </div>
    <DevelopmentNews feed={state.developmentNews} asOf={now.getTime()} />
  </div></ServerLocalized>);
}
