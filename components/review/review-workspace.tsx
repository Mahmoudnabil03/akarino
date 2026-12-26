"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, ExternalLink, MessageSquareText, Search, ShieldCheck } from "lucide-react";
import type { AppState } from "@/server/db/types";
import { Badge } from "@/components/ui/badge";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { DraftReviewCard } from "./draft-review-card";
import { cn, draftStatusLabels, formatNumber, intentLabels, messageProcessingLabel, messageProcessingTone, providerLabels, reasonLabels, relativeTime } from "@/lib/utils";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { useI18n } from "@/components/i18n/i18n-provider";
import { localizedInitial } from "@/lib/i18n/translate";

const statuses = [
  { value: "pending", label: "قيد المراجعة" }, { value: "edited", label: "عُدّلت" }, { value: "approved", label: "معتمدة" },
  { value: "rejected", label: "مرفوضة" }, { value: "stale", label: "قديمة" }, { value: "sent", label: "تم إرسالها" }, { value: "failed", label: "فشل الإرسال" }, { value: "all", label: "الكل" },
];

export function ReviewWorkspace({ state, initialDraftId, initialStatus, isDemo = false }: { state: AppState; initialDraftId?: string; initialStatus?: string; isDemo?: boolean }) {
  const router = useRouter();
  const { language } = useI18n();
  const [status, setStatus] = useState(initialStatus || "pending"); const [channel, setChannel] = useState("all"); const [type, setType] = useState("all"); const [assignee, setAssignee] = useState("all"); const [intent, setIntent] = useState("all"); const [confidence, setConfidence] = useState("all"); const [reason, setReason] = useState("all"); const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(initialDraftId || state.drafts.find((draft) => draft.status === "pending")?.id || state.drafts[0]?.id || "");
  const filtered = useMemo(() => state.drafts.filter((draft) => {
    const conversation = state.conversations.find((item) => item.id === draft.conversationId); const contact = state.contacts.find((item) => item.id === conversation?.contactId);
    if (status === "edited" && draft.reviewerAction !== "edited") return false;
    if (status === "approved" && !["approved", "sent"].includes(draft.status)) return false;
    if (!["all", "edited", "approved"].includes(status) && draft.status !== status) return false;
    if (channel !== "all" && conversation?.provider !== channel) return false;
    if (type !== "all" && conversation?.type !== type) return false;
    if (assignee !== "all" && conversation?.assigneeId !== assignee) return false;
    if (intent !== "all" && draft.intent !== intent) return false;
    if (confidence === "low" && draft.confidence >= 0.8) return false;
    if (confidence === "high" && draft.confidence < 0.8) return false;
    if (reason !== "all" && !draft.reasonCodes.includes(reason as typeof draft.reasonCodes[number])) return false;
    if (query && !`${contact?.name} ${draft.text}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  }).sort((a, b) => a.status === "pending" && b.status === "pending" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)), [state.drafts, state.conversations, state.contacts, status, channel, type, assignee, intent, confidence, reason, query]);
  const selected = (initialDraftId ? state.drafts.find((draft) => draft.id === selectedId) : undefined) || filtered.find((draft) => draft.id === selectedId) || filtered[0];
  const conversation = state.conversations.find((item) => item.id === selected?.conversationId);
  const contact = state.contacts.find((item) => item.id === conversation?.contactId);
  const source = state.messages.find((item) => item.id === selected?.sourceMessageId);
  const contextMessages = state.messages.filter((item) => item.conversationId === selected?.conversationId && item.kind === "text").sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-5);

  function select(id: string) { setSelectedId(id); router.replace(`/review?draft=${id}`, { scroll: false }); }
  function clearFilters() { setChannel("all"); setType("all"); setAssignee("all"); setIntent("all"); setConfidence("all"); setReason("all"); setQuery(""); }

  return <LocalizedTree><div className="grid min-h-[680px] bg-surface lg:grid-cols-[340px_minmax(0,1fr)]">
    {/* Logical border so the divider faces the detail pane in both RTL and LTR. */}
    <aside className="border-e border-line max-lg:border-b max-lg:border-e-0">
      <div className="border-b border-line p-3">
        <label htmlFor="review-status" className="mb-1 block text-xs font-semibold text-muted">حالة المراجعة</label>
        <select id="review-status" className="field min-h-[38px] px-3 py-2 text-sm" value={status} onChange={(event) => setStatus(event.target.value)}>
          {statuses.map((item) => {
            const count = state.drafts.filter((draft) => item.value === "all" ? true : item.value === "edited" ? draft.reviewerAction === "edited" : item.value === "approved" ? ["approved", "sent"].includes(draft.status) : draft.status === item.value).length;
            return <option key={item.value} value={item.value}>{`${item.label} (${formatNumber(count)})`}</option>;
          })}
        </select>
      </div>
      <div className="border-b border-line p-3"><div className="relative"><Search size={15} className="absolute start-3 top-3 text-muted" /><input value={query} onChange={(event) => setQuery(event.target.value)} className="field min-h-[36px] ps-9 text-xs" placeholder="بحث في المسودات" /></div><div className="mt-2 grid grid-cols-2 gap-2"><select className="field min-h-[34px] px-2 py-1 text-xs" value={channel} onChange={(event) => setChannel(event.target.value)} aria-label="القناة"><option value="all">كل القنوات</option>{(isDemo ? ["simulator", "messenger", "instagram", "youtube", "tiktok"] : ["messenger", "instagram", "youtube", "tiktok"]).map((item) => <option key={item} value={item}>{providerLabels[item as keyof typeof providerLabels]}</option>)}</select><select className="field min-h-[34px] px-2 py-1 text-xs" value={type} onChange={(event) => setType(event.target.value)} aria-label="نوع المحادثة"><option value="all">خاص وتعليقات</option><option value="private">رسائل خاصة</option><option value="comment">تعليقات عامة</option></select></div><button className="mt-3 flex w-full items-center justify-between text-xs text-muted" onClick={() => document.getElementById("advanced-filters")?.classList.toggle("hidden")}><span>مرشحات متقدمة</span><span>{`${[assignee, intent, confidence, reason].filter((item) => item !== "all").length} مفعّلة`}</span></button><div id="advanced-filters" className="mt-2 hidden grid-cols-2 gap-2 [&:not(.hidden)]:grid"><select className="field min-h-[34px] px-2 py-1 text-xs" value={assignee} onChange={(event) => setAssignee(event.target.value)}><option value="all">كل المسؤولين</option>{state.users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select><select className="field min-h-[34px] px-2 py-1 text-xs" value={intent} onChange={(event) => setIntent(event.target.value)}><option value="all">كل الأغراض</option>{[...new Set(state.drafts.map((draft) => draft.intent))].map((item) => <option key={item} value={item}>{intentLabels[item] || item}</option>)}</select><select className="field min-h-[34px] px-2 py-1 text-xs" value={confidence} onChange={(event) => setConfidence(event.target.value)}><option value="all">كل مستويات الثقة</option><option value="high">ثقة ٨٠٪ أو أكثر</option><option value="low">ثقة أقل من ٨٠٪</option></select><select className="field min-h-[34px] px-2 py-1 text-xs" value={reason} onChange={(event) => setReason(event.target.value)}><option value="all">كل أسباب المراجعة</option>{["PRICE_NEGOTIATION", "LOW_CONFIDENCE", "CUSTOMER_REQUESTED_HUMAN", "APPOINTMENT_CONFIRMATION", "PUBLIC_COMMENT_PRIVACY", "CONTRACT_OR_PAYMENT", "INVENTORY_UNCERTAINTY"].map((item) => <option key={item} value={item}>{reasonLabels[item] || item}</option>)}</select><select className="field col-span-2 min-h-[34px] px-2 py-1 text-xs" value={status} onChange={(event) => setStatus(event.target.value)}>{statuses.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div></div>
      <div className="flex items-center justify-between border-b border-line px-4 py-2 text-xs text-muted"><span>{`${formatNumber(filtered.length)} مسودات`}</span>{[channel, type, assignee, intent, confidence, reason].some((item) => item !== "all") && <button className="link" onClick={clearFilters}>مسح المرشحات</button>}</div>
      <div className="max-h-[520px] overflow-y-auto lg:max-h-[calc(100dvh-385px)]">{filtered.map((draft) => { const conv = state.conversations.find((item) => item.id === draft.conversationId); const itemContact = state.contacts.find((item) => item.id === conv?.contactId); return <button key={draft.id} onClick={() => select(draft.id)} className={cn("w-full border-b border-line p-4 text-start hover:bg-surface-2", selected?.id === draft.id && "bg-pale selected-row")}><div className="flex items-center gap-2"><ChannelIcon provider={conv?.provider || "simulator"} size={14} /><span className="flex-1 truncate text-sm font-semibold">{itemContact?.name}</span><span className="flex-none text-xs text-muted">{relativeTime(draft.createdAt)}</span></div><p className="mt-2 line-clamp-2 text-xs leading-5 text-ink-soft">{draft.text}</p><div className="mt-2 flex flex-wrap items-center gap-1.5"><Badge tone={draft.status === "pending" ? "amber" : draft.status === "sent" ? "green" : draft.status === "failed" ? "red" : "neutral"}>{draftStatusLabels[draft.status]}</Badge><span className="text-xs text-muted">{intentLabels[draft.intent] || draft.intent}</span><span className="ms-auto text-xs text-muted">{formatNumber(Math.round(draft.confidence * 100))}٪</span></div></button>; })}{!filtered.length && <div className="p-8 text-center"><CheckCircle2 size={30} className="mx-auto mb-3 text-accent" /><p className="text-sm font-semibold">لا توجد نتائج</p><p className="mt-1 text-xs text-muted">غيّر الحالة أو امسح المرشحات لعرض مسودات أخرى.</p></div>}</div>
    </aside>
    <section className="min-w-0 bg-surface-2 p-4 sm:p-6">{selected && conversation ? <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex flex-wrap items-center gap-3"><span className="avatar avatar-lg" style={{ background: contact?.avatarColor + "33" }}>{localizedInitial(contact?.name, language, contact?.username)}</span><div className="min-w-0 flex-1"><div className="flex min-w-0 items-center gap-2"><h2 className="truncate text-base" title={contact?.name}>{contact?.name}</h2><span className="flex-none text-muted"><ChannelIcon provider={conversation.provider} size={15} /></span></div><p className="mt-1 text-xs text-muted">{providerLabels[conversation.provider]} · {conversation.type === "comment" ? "تعليق عام" : "رسالة خاصة"} · {state.users.find((user) => user.id === conversation.assigneeId)?.name}</p></div><Link href={`/inbox?conversation=${conversation.id}`} className="btn btn-secondary btn-sm flex-none">فتح المحادثة<ExternalLink size={14} /></Link></div>
      <div className="mb-4 surface p-4"><div className="mb-3 flex items-center gap-2 text-xs font-semibold text-muted"><MessageSquareText size={15} />السياق الذي بنى عليه الوكيل المسودة</div><div className="space-y-2">{contextMessages.map((message) => <div key={message.id} className={cn("max-w-[90%] rounded px-3 py-2 text-sm leading-6", message.direction === "incoming" ? "bg-neutral-pale" : "ms-auto bg-pale")}><p dir="auto">{message.text}</p><span className="text-xs text-muted">{message.direction === "incoming" ? contact?.name : "الفريق"} · {relativeTime(message.createdAt)}</span>{message.direction === "incoming" && message.processing && <span className="ms-2 inline-block"><Badge tone={messageProcessingTone(message.processing)}>{messageProcessingLabel(message.processing)}</Badge></span>}</div>)}</div>{source && selected.conversationVersion !== conversation.version && <p className="mt-3 flex items-center gap-2 rounded bg-amber-pale p-2 text-xs text-amber-ink"><Clock3 size={14} />وصل سياق أحدث بعد هذه المسودة؛ الإرسال محظور.</p>}</div>
      <DraftReviewCard key={`${selected.id}-${selected.status}-${selected.conversationVersion}`} draft={selected} state={state} />
      <div className="mt-4 flex items-start gap-2 text-xs leading-6 text-muted"><ShieldCheck size={16} className="mt-1 flex-none text-accent" /><p>يتحقق النظام عند الإرسال من حالة المسودة، إصدار المحادثة، توفر الوحدات، وضع الذكاء الاصطناعي، ونافذة رد القناة. التعديل لا يدرب الوكيل تلقائيًا؛ يُحفظ كمقترح للمراجعة.</p></div>
    </div> : <EmptyState title="لا توجد مسودة محددة" description="اختر مسودة من الطابور أو استقبل رسالة جديدة من المحاكي." />}</section>
  </div></LocalizedTree>;
}
