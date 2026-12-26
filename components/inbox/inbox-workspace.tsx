"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, CheckCheck, CircleAlert, Clock3, Inbox as InboxIcon, ListFilter, MessageSquareText, NotebookPen, PanelRight, Pause, Play, Plus, Search, Send, UserRound, UserRoundCheck } from "lucide-react";
import type { AppState, User } from "@/server/db/types";
import { refreshContactProfileAction } from "@/server/actions/contact-profile";
import { addInternalNoteAction, markConversationReadAction, regenerateDraftAction, retryMessageAnalysisAction, sendManualReplyAction, setConversationModeAction } from "@/server/actions/conversations";
import { isPlaceholderContactName } from "@/lib/contact-names";
import { AssignAgentControl } from "@/components/assignment/assignment-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Drawer } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { cn, formatNumber, formatTime, messageProcessingLabel, messageProcessingTone, providerLabels, relativeTime } from "@/lib/utils";
import { DraftReviewCard } from "@/components/review/draft-review-card";
import { ConversationContext } from "./conversation-context";
import { SimulatorModal } from "./simulator-modal";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { useI18n } from "@/components/i18n/i18n-provider";
import { localizedInitial } from "@/lib/i18n/translate";
import { useWorkspaceRefresh } from "@/lib/use-workspace-refresh";

export function InboxWorkspace({ state, initialConversationId, openSimulator, user, isDemo = false }: { state: AppState; initialConversationId?: string; openSimulator?: boolean; user: User; isDemo?: boolean }) {
  useWorkspaceRefresh();
  const router = useRouter(); const { toast } = useToast();
  const { language } = useI18n();
  const [selectedId, setSelectedId] = useState(initialConversationId || state.conversations[0]?.id || "");
  const [query, setQuery] = useState(""); const [channel, setChannel] = useState("all"); const [status, setStatus] = useState("all");
  const [composerTab, setComposerTab] = useState<"reply" | "note">("reply"); const [composer, setComposer] = useState(""); const [busy, setBusy] = useState("");
  const [simulatorOpen, setSimulatorOpen] = useState(user.role === "admin" && isDemo && Boolean(openSimulator)); const [simulatorCurrent, setSimulatorCurrent] = useState(false);
  const [mobileList, setMobileList] = useState(false); const [mobileContext, setMobileContext] = useState(false); const [showManual, setShowManual] = useState(false);
  const marked = useRef(new Set<string>());
  const profileAttempts = useRef(new Set<string>());
  // Never substitute another customer while a newly selected conversation is loading.
  const selected = state.conversations.find((item) => item.id === selectedId);
  const contact = state.contacts.find((item) => item.id === selected?.contactId);
  const messages = useMemo(() => state.messages.filter((item) => item.conversationId === selected?.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [state.messages, selected?.id]);
  const pendingDraft = state.drafts.filter((draft) => draft.conversationId === selected?.id && draft.status === "pending").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const latestDraft = state.drafts.filter((draft) => draft.conversationId === selected?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  useEffect(() => {
    if (selected && selected.unread > 0 && !marked.current.has(selected.id)) {
      marked.current.add(selected.id); void markConversationReadAction(selected.id).then(() => router.refresh());
    }
  }, [selected, router]);

  // Contacts created from Messenger/Instagram webhooks start with a placeholder name.
  // Try once per opened conversation to backfill the real profile name from Meta.
  useEffect(() => {
    if (!selected || !contact || !isPlaceholderContactName(contact.name)) return;
    if (selected.provider !== "messenger" && selected.provider !== "instagram") return;
    if (profileAttempts.current.has(contact.id)) return;
    profileAttempts.current.add(contact.id);
    void refreshContactProfileAction(contact.id).then((result) => { if (result.ok) router.refresh(); }).catch(() => undefined);
  }, [selected, contact, router]);

  const filtered = useMemo(() => state.conversations.filter((conversation) => {
    const contact = state.contacts.find((item) => item.id === conversation.contactId);
    const last = state.messages.filter((item) => item.conversationId === conversation.id && item.kind === "text").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (query && !`${contact?.name} ${contact?.username} ${last?.text}`.toLowerCase().includes(query.toLowerCase())) return false;
    if (channel !== "all" && conversation.provider !== channel) return false;
    if (status === "unread" && !conversation.unread) return false;
    if (status === "review" && conversation.status !== "waiting_review") return false;
    if (status === "human" && conversation.aiMode === "supervised") return false;
    if (status === "unassigned" && conversation.assigneeId) return false;
    return true;
  }).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)), [state.conversations, state.contacts, state.messages, query, channel, status]);

  function selectConversation(id: string) { setSelectedId(id); setComposer(""); setShowManual(false); setMobileList(false); router.replace(`/inbox?conversation=${id}`, { scroll: false }); }
  function selectSimulatorConversation(id: string) { setSelectedId(id); setComposer(""); setShowManual(false); }
  function openSimulatorForCurrent(current: boolean) { setSimulatorCurrent(current); setSimulatorOpen(true); }

  async function run(key: string, action: Promise<{ ok: boolean; message: string }>, clear = false) {
    setBusy(key); const result = await action; setBusy(""); toast(result.message, !result.ok); if (result.ok && clear) setComposer(""); router.refresh();
  }

  async function submitComposer() {
    if (!selected || !composer.trim()) return;
    if (composerTab === "note") await run("note", addInternalNoteAction(selected.id, composer), true);
    else await run("manual", sendManualReplyAction(selected.id, composer), true);
  }

  const unassignedCount = state.conversations.filter((conversation) => !conversation.assigneeId).length;
  const listContent = <div className="flex h-full min-h-0 flex-col bg-surface"><div className="border-b border-line p-3"><div className="relative"><Search size={16} className="absolute start-3 top-3 text-muted" /><input className="field min-h-[38px] ps-9 text-sm" placeholder="بحث في المحادثات" value={query} onChange={(event) => setQuery(event.target.value)} /></div><div className="mt-2 grid grid-cols-2 gap-2"><select className="field min-h-[34px] px-2 py-1 text-xs" value={channel} onChange={(event) => setChannel(event.target.value)} aria-label="تصفية القناة"><option value="all">كل القنوات</option>{isDemo && <option value="simulator">المحاكي</option>}<option value="whatsapp">WhatsApp</option><option value="messenger">Messenger</option><option value="instagram">Instagram</option><option value="youtube">YouTube</option><option value="tiktok">TikTok</option></select><select className="field min-h-[34px] px-2 py-1 text-xs" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="تصفية الحالة"><option value="all">كل الحالات</option>{user.role === "admin" && <option value="unassigned">{`غير مسند (${formatNumber(unassignedCount)})`}</option>}<option value="unread">غير مقروءة</option><option value="review">بانتظار المراجعة</option><option value="human">تدخل بشري</option></select></div></div>
    <div className="flex items-center justify-between border-b border-line px-4 py-2 text-xs text-muted"><span>{`${formatNumber(filtered.length)} محادثات`}</span><span className="flex items-center gap-1"><ListFilter size={13} />الأحدث أولًا</span></div>
    <div className="min-h-0 flex-1 overflow-y-auto">{filtered.map((conversation) => {
      const itemContact = state.contacts.find((item) => item.id === conversation.contactId); const last = state.messages.filter((item) => item.conversationId === conversation.id && item.kind === "text").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      const hasReview = state.drafts.some((draft) => draft.conversationId === conversation.id && draft.status === "pending"); const assignee = state.users.find((user) => user.id === conversation.assigneeId);
      return <button key={conversation.id} onClick={() => selectConversation(conversation.id)} className={cn("w-full border-b border-line px-4 py-3 text-start transition hover:bg-surface-2", selected?.id === conversation.id && "bg-pale selected-row")} aria-pressed={selected?.id === conversation.id}>
        <div className="flex items-center gap-2"><span className="relative flex-none"><span className="avatar" style={{ background: itemContact?.avatarColor + "33" }}>{localizedInitial(itemContact?.name, language, itemContact?.username)}</span><span className="absolute -bottom-1 -left-1 rounded-full border border-surface bg-surface p-0.5 text-muted"><ChannelIcon provider={conversation.provider} size={11} /></span></span><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><span className={cn("truncate text-sm", conversation.unread > 0 && "font-semibold")}>{itemContact?.name}</span><span className="flex-none text-xs text-muted">{relativeTime(conversation.lastMessageAt)}</span></div><div className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted"><span className="flex-none">{providerLabels[conversation.provider]}</span>·<span className="flex-none">{conversation.type === "comment" ? "تعليق عام" : "خاص"}</span>{assignee && <>·<span className="truncate">{assignee.name.split(" ")[0]}</span></>}</div></div></div>
        <p className={cn("mt-2 line-clamp-1 text-xs text-muted", conversation.unread > 0 && "font-medium text-ink-soft")}>{last?.text || "لا توجد رسائل"}</p><div className="mt-2 flex flex-wrap items-center gap-1.5">{conversation.unread > 0 && <Badge tone="green">{formatNumber(conversation.unread)} جديد</Badge>}{!conversation.assigneeId && <Badge tone="amber">بانتظار الإسناد</Badge>}{hasReview && <Badge tone="amber">مراجعة</Badge>}{conversation.aiMode !== "supervised" && <Badge tone="neutral"><UserRound size={11} />{conversation.aiMode === "human" ? "تولي بشري" : "متوقف"}</Badge>}</div>
      </button>;
    })}{!filtered.length && <div className="p-6 text-center text-sm text-muted"><Search size={25} className="mx-auto mb-2" />لا توجد محادثات بهذه المرشحات.<button className="link mt-2 block w-full" onClick={() => { setQuery(""); setChannel("all"); setStatus("all"); }}>مسح المرشحات</button></div>}</div>
  </div>;

  return <LocalizedTree><>
    <div className="inbox-row flex h-[calc(100dvh-64px)] min-h-[560px] overflow-hidden max-md:h-[calc(100dvh-58px)]">
      <aside className="hidden w-[clamp(248px,24vw,302px)] flex-none border-r border-line md:block">{listContent}</aside>
      <section className="flex min-w-0 flex-1 flex-col bg-surface-2">
        {selected ? <>
          {/* The header is its own container: controls collapse to icon-only (tooltips kept via
              title/aria-label) and the assignment control hides when the pane is narrow, so the
              bar never overflows into the conversation list or the context panel. */}
          <header className="@container flex min-h-[70px] flex-none items-center gap-2 border-b border-line bg-surface px-3 sm:gap-3 sm:px-4"><button className="icon-btn md:hidden" onClick={() => setMobileList(true)} aria-label="فتح قائمة المحادثات"><InboxIcon size={20} /></button><span className="avatar avatar-lg hidden sm:inline-flex" style={{ background: contact?.avatarColor + "33" }}>{localizedInitial(contact?.name, language, contact?.username)}</span><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h2 className="truncate text-[15px]" title={contact?.name}>{contact?.name}</h2><span className="flex-none text-muted"><ChannelIcon provider={selected.provider} size={15} /></span>{selected.type === "comment" && <Badge tone="blue" className="flex-none">تعليق عام</Badge>}</div><p className="mt-0.5 truncate text-xs text-muted">{selected.subject || `@${contact?.username}`} {selected.replyWindowEndsAt && new Date(selected.replyWindowEndsAt) > new Date() && <>{`· نافذة الرد حتى ${formatTime(selected.replyWindowEndsAt)}`}</>}</p></div>
            {user.role === "admin" && <div className="hidden flex-none @min-[780px]:block"><AssignAgentControl recordType="conversation" recordId={selected.id} isAssigned={Boolean(selected.assigneeId)} recordLabel="المحادثة" agents={state.users.filter((item) => item.active && item.role === "agent")} /></div>}
            {user.role === "admin" && isDemo && <Button variant="secondary" size="sm" className="flex-none" aria-label="رد العميل" title="رد العميل" onClick={() => openSimulatorForCurrent(true)}><Play size={14} /><span className="hidden @min-[780px]:inline">رد العميل</span></Button>}
            {selected.aiMode === "supervised" ? <><Button variant="secondary" size="sm" className="flex-none" aria-label="تولي المحادثة" title="تولي المحادثة" onClick={() => run("human", setConversationModeAction(selected.id, "human"))} loading={busy === "human"}><UserRoundCheck size={15} /><span className="hidden @min-[780px]:inline">تولي المحادثة</span></Button><button className="icon-btn" onClick={() => run("pause", setConversationModeAction(selected.id, "paused"))} title="إيقاف الوكيل مؤقتًا" aria-label="إيقاف الوكيل مؤقتًا"><Pause size={18} /></button></> : <Button variant="secondary" size="sm" className="flex-none" aria-label="استئناف الوكيل" title="استئناف الوكيل" onClick={() => run("resume", setConversationModeAction(selected.id, "supervised"))} loading={busy === "resume"}><Bot size={15} /><span className="hidden @min-[780px]:inline">استئناف الوكيل</span></Button>}
            <button className="icon-btn xl:hidden" onClick={() => setMobileContext(true)} aria-label="بيانات العميل" title="بيانات العميل"><PanelRight size={19} /></button>
          </header>
          {selected.aiMode !== "supervised" && <div className="flex flex-none items-center gap-2 border-b border-amber-line bg-amber-pale px-4 py-2 text-xs text-amber-ink"><UserRoundCheck size={15} className="flex-none" /><span>{selected.aiMode === "human" ? "أنت تدير هذه المحادثة يدويًا. توليد الردود الذكية متوقف." : "الوكيل متوقف مؤقتًا. يمكنك إرسال رد يدوي أو استئنافه."}</span></div>}
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6" id="message-scroll"><div className="mx-auto max-w-3xl">
            <div className="mb-5 text-center"><Badge>{`بداية المحادثة · ${providerLabels[selected.provider]}`}</Badge></div>
            {messages.map((message) => {
              if (message.kind === "system") return <div key={message.id} className="my-4 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" /><span>{message.text}</span><span className="h-px flex-1 bg-line" /></div>;
              if (message.kind === "note") return <div key={message.id} className="mx-auto my-3 max-w-[90%] rounded-md border border-amber-line bg-amber-pale p-3"><div className="mb-1 flex items-center gap-2 text-xs font-semibold text-amber-ink"><NotebookPen size={14} />ملاحظة داخلية — لا تُرسل للعميل</div><p className="whitespace-pre-wrap text-sm leading-6" dir="auto">{message.text}</p><p className="mt-1 text-xs text-amber-ink">{state.users.find((user) => user.id === message.authorId)?.name} · {formatTime(message.createdAt)}</p></div>;
              const incoming = message.direction === "incoming";
              const messageDraft = incoming ? state.drafts.filter((draft) => draft.sourceMessageId === message.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] : undefined;
              const processing = incoming ? message.processing : undefined;
              const canRetry = Boolean(processing && messageDraft && !messageDraft.automation && (processing.status === "failed" || processing.status === "skipped") && processing.reason !== "stale_message");
              return <div key={message.id} className={cn("mb-3 flex", incoming ? "justify-start" : "justify-end")}><div className={cn("max-w-[86%] rounded-lg border px-3.5 py-2.5 sm:max-w-[75%]", incoming ? "rounded-tr-none border-line bg-surface" : "rounded-tl-none border-pale-line bg-pale")}><p className="whitespace-pre-wrap break-words text-sm leading-7" dir="auto">{message.text}</p><div className={cn("mt-1 flex items-center gap-1 text-xs text-muted", !incoming && "justify-end")}><span>{formatTime(message.createdAt)}</span>{!incoming && <>{message.delivery === "sent" && <><CheckCheck size={13} className="text-accent" /><span>تم الإرسال</span></>}{message.delivery === "pending" && <><Clock3 size={12} /><span>جارٍ الإرسال</span></>}{message.delivery === "failed" && <><CircleAlert size={12} className="text-danger" /><span className="text-danger">فشل</span></>}{message.delivery === "uncertain" && <><CircleAlert size={12} className="text-amber" /><span>غير مؤكد</span></>}</>}</div>{processing && <div className="mt-1.5 flex flex-wrap items-center gap-1.5"><Badge tone={messageProcessingTone(processing)}>{messageProcessingLabel(processing)}</Badge>{canRetry && messageDraft && <button className="link text-xs" onClick={() => run(`retry-${message.id}`, retryMessageAnalysisAction(messageDraft.id))} disabled={busy !== ""}>{busy === `retry-${message.id}` ? "جارٍ التحليل…" : "إعادة تحليل الرسالة"}</button>}</div>}</div></div>;
            })}
          </div></div>
          <footer className="max-h-[58dvh] flex-none overflow-y-auto border-t border-line bg-surface p-3 sm:px-4"><div className="mx-auto max-w-4xl">
            {pendingDraft && <DraftReviewCard key={`${pendingDraft.id}-${pendingDraft.conversationVersion}`} draft={pendingDraft} state={state} />}
            {!pendingDraft && latestDraft && latestDraft.status !== "sent" && selected.aiMode === "supervised" && <div className="mb-2 flex items-center justify-between rounded border border-line bg-surface-2 px-3 py-2 text-xs text-muted"><span>لا توجد مسودة نشطة. آخر مسودة: {latestDraft.status === "stale" ? "قديمة" : latestDraft.status === "rejected" ? "مرفوضة" : "فشلت"}.</span><button className="link" onClick={() => run("regenerate", regenerateDraftAction(selected.id))} disabled={busy !== ""}>توليد مسودة جديدة</button></div>}
            {(!pendingDraft || showManual) && <><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div className="flex gap-1"><button onClick={() => { if (composerTab !== "reply") setComposer(""); setComposerTab("reply"); }} className={cn("rounded px-3 py-1.5 text-xs", composerTab === "reply" ? "bg-pale font-semibold" : "text-muted")}><MessageSquareText size={13} className="me-1 inline" />رد يدوي</button><button onClick={() => { if (composerTab !== "note") setComposer(""); setComposerTab("note"); }} className={cn("rounded px-3 py-1.5 text-xs", composerTab === "note" ? "bg-amber-pale font-semibold text-amber-ink" : "text-muted")}><NotebookPen size={13} className="me-1 inline" />ملاحظة داخلية</button></div><span className="text-xs text-faint">Ctrl + Enter للإرسال</span></div><div className={cn("rounded-lg border bg-surface p-2", composerTab === "note" ? "border-amber-line" : "border-line-strong")}><textarea className="min-h-[64px] w-full resize-none border-0 bg-transparent p-1 text-sm leading-6 outline-none" placeholder={composerTab === "note" ? "ملاحظة للفريق فقط…" : "اكتب ردك للعميل…"} value={composer} onChange={(event) => setComposer(event.target.value)} onKeyDown={(event) => { if (event.ctrlKey && event.key === "Enter") { event.preventDefault(); void submitComposer(); } }} dir="auto" /><div className="flex items-center justify-between border-t border-line pt-2"><span className="text-xs text-muted">{composerTab === "note" ? "لن تظهر هذه الملاحظة خارج عقارينو" : selected.provider === "simulator" ? "سيُرسل عبر المحاكي" : "سيُرسل عبر القناة المتصلة فقط"}</span><Button size="sm" variant={composerTab === "note" ? "amber" : "primary"} onClick={() => void submitComposer()} loading={busy === "manual" || busy === "note"} disabled={!composer.trim() || busy !== ""}>{composerTab === "note" ? <NotebookPen size={14} /> : <Send size={14} />}{composerTab === "note" ? "حفظ الملاحظة" : "إرسال الرد"}</Button></div></div></>}
            {pendingDraft && !showManual && <button onClick={() => setShowManual(true)} className="mt-2 text-xs text-muted underline">أو اكتب ردًا يدويًا / ملاحظة داخلية</button>}
          </div></footer>
        </> : <EmptyState title="ابدأ محادثتك الأولى" description={user.role === "admin" && isDemo ? "استخدم المحاكي لاختبار رحلة عميل كاملة من الرسالة إلى الاعتماد والإرسال." : "ستظهر المحادثات المسندة إليك هنا."} action={user.role === "admin" && isDemo ? <Button onClick={() => openSimulatorForCurrent(false)}><Plus size={16} />محادثة تجريبية</Button> : undefined} />}
      </section>
      {selected && <aside className="hidden w-[clamp(280px,23vw,340px)] flex-none border-l border-line xl:block"><ConversationContext conversation={selected} state={state} activeDraft={pendingDraft} user={user} /></aside>}
    </div>
    {user.role === "admin" && isDemo && <Button onClick={() => openSimulatorForCurrent(false)} className="fixed bottom-5 left-5 z-20 shadow-lg" size="sm"><Plus size={16} />محاكاة رسالة</Button>}
    {user.role === "admin" && isDemo && <SimulatorModal key={`${simulatorOpen}-${simulatorCurrent}-${selected?.id || "none"}`} open={simulatorOpen} onOpenChange={setSimulatorOpen} currentConversation={selected} startWithCurrent={simulatorCurrent} onConversation={selectSimulatorConversation} />}
    <Drawer open={mobileList} onOpenChange={setMobileList} title="المحادثات"><div className="h-[calc(100dvh-150px)]">{listContent}</div></Drawer>
    {selected && <Drawer open={mobileContext} onOpenChange={setMobileContext} title="بيانات العميل" className="drawer-context"><div className="h-[calc(100dvh-150px)]"><ConversationContext conversation={selected} state={state} activeDraft={pendingDraft} user={user} /></div></Drawer>}
  </></LocalizedTree>;
}
