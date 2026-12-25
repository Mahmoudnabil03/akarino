"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Building2, Check, CircleAlert, PencilLine, RotateCcw, Send, ShieldAlert, UserRoundCheck } from "lucide-react";
import type { AppState, RejectionReasonCode, ReplyDraft } from "@/server/db/types";
import { rejectionReasonLabels, rejectionReasons } from "@/lib/rejection-reasons";
import {
  acceptStageSuggestionAction, approveDraftAction, rejectDraftAction, rejectStageSuggestionAction,
  retryMessageAnalysisAction, setConversationModeAction, undoAutomaticBookingAction, undoAutomaticStageAction,
} from "@/server/actions/conversations";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { draftStatusLabels, formatMoney, formatNumber, intentLabels, messageProcessingLabel, reasonLabels, relativeTime } from "@/lib/utils";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { leadStageNames } from "@/lib/lead-stage-summary";

const appointmentSyncLabels: Record<string, string> = {
  pending: "قيد المزامنة مع Google", synced: "متزامنة مع Google", failed: "فشلت المزامنة مع Google",
  not_connected: "محفوظة في عقارينو فقط", conflict: "تعارض في تقويم Google",
};

export function DraftReviewCard({ draft, state, takeover = true, onDone }: { draft: ReplyDraft; state: AppState; takeover?: boolean; onDone?: () => void }) {
  const router = useRouter(); const { toast } = useToast();
  const [text, setText] = useState(draft.finalText || draft.text); const [busy, setBusy] = useState("");
  // Optional structured rejection feedback: reason, note, and an optional corrected reply that
  // becomes a proposed lesson. Plain rejection (no reason) stays exactly as before.
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState<RejectionReasonCode | "">("");
  const [reasonNote, setReasonNote] = useState("");
  const [correctedReply, setCorrectedReply] = useState("");
  const listings = draft.listingIds.map((id) => state.listings.find((item) => item.id === id)).filter(Boolean);
  const edited = text.trim() !== draft.text;
  const pending = draft.status === "pending";
  const automation = draft.automation;
  const lead = state.leads.find(item => item.conversationId === draft.conversationId);
  const conversation = state.conversations.find(item => item.id === draft.conversationId);
  const sourceMessage = state.messages.find(item => item.id === draft.sourceMessageId);
  const processing = sourceMessage?.processing;
  const linkedAppointment = automation?.appointment.appointmentId ? state.appointments.find(item => item.id === automation.appointment.appointmentId) : undefined;
  const appointmentQuery = new URLSearchParams({ [automation?.appointment.kind === "office" ? "newOffice" : "new"]: "true", conversation: draft.conversationId });
  if (conversation) appointmentQuery.set("contact", conversation.contactId);
  if (automation?.appointment.start) appointmentQuery.set("time", automation.appointment.start);

  async function run(key: string, action: () => Promise<{ ok: boolean; message: string }>) {
    setBusy(key); const result = await action(); setBusy(""); toast(result.message, !result.ok);
    if (result.ok || draft.status === "pending") { router.refresh(); if (result.ok) onDone?.(); }
  }

  const appointment = automation?.appointment;
  const canRetry = Boolean(processing && (processing.status === "failed" || processing.status === "skipped") && processing.reason !== "stale_message" && !automation);
  return <LocalizedTree><section className="border border-amber-line bg-amber-surface" aria-label="مراجعة مسودة الذكاء الاصطناعي">
    <div className="flex flex-wrap items-center gap-2 border-b border-amber-line px-4 py-3"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-line text-amber"><PencilLine size={15} /></span><h3 className="text-sm">مسودة الوكيل</h3><Badge tone={draft.status === "pending" ? "amber" : draft.status === "sent" ? "green" : draft.status === "failed" ? "red" : "neutral"}>{draftStatusLabels[draft.status]}</Badge><span className="text-xs text-muted">{`${intentLabels[draft.intent] || draft.intent} · ثقة ${formatNumber(Math.round(draft.confidence * 100))}٪ · ${relativeTime(draft.createdAt)}`}</span></div>
    {draft.reasonCodes.length > 0 && <div className="flex flex-wrap gap-2 border-b border-amber-line bg-amber-pale px-4 py-2">{draft.reasonCodes.map((reason) => <Badge key={reason} tone="amber"><ShieldAlert size={12} />{reasonLabels[reason]}</Badge>)}</div>}
    <div className="p-4">
      {processing && <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <Badge tone={processing.status === "completed" ? "green" : processing.status === "failed" ? "red" : processing.status === "pending" ? "amber" : "neutral"}>{messageProcessingLabel(processing)}</Badge>
        {canRetry && <Button size="sm" variant="secondary" onClick={() => run("retry", () => retryMessageAnalysisAction(draft.id))} loading={busy === "retry"} disabled={busy !== ""}><RotateCcw size={13} />إعادة تحليل الرسالة</Button>}
      </div>}
      {automation && <div className="mb-3 space-y-2 rounded border border-line bg-surface p-3 text-xs">
        {automation.stage && automation.stageDecision === "applied" && <div className="flex flex-wrap items-center gap-2"><p><span>تم تحديث المرحلة إلى</span> <span className="font-semibold">{leadStageNames[automation.stage]}</span><span> · {`${Math.round(automation.confidence * 100)}٪`}</span></p>
          <Button size="sm" variant="ghost" onClick={() => run("undo-stage", () => undoAutomaticStageAction(draft.id))} loading={busy === "undo-stage"} disabled={busy !== ""}><RotateCcw size={13} />التراجع</Button></div>}
        {automation.stage && automation.stageDecision === "suggest" && <div className="flex flex-wrap items-center gap-2"><p><span>المرحلة المقترحة</span> <span className="font-semibold">{leadStageNames[automation.stage]}</span><span> · {`${Math.round(automation.confidence * 100)}٪`}</span></p>
          {lead && <a className="link" href={`/leads?lead=${lead.id}`}>مراجعة العميل</a>}
          <Button size="sm" variant="secondary" onClick={() => run("accept-stage", () => acceptStageSuggestionAction(draft.id))} loading={busy === "accept-stage"} disabled={busy !== ""}><Check size={14} />قبول المقترح</Button>
          <Button size="sm" variant="ghost" onClick={() => run("reject-stage", () => rejectStageSuggestionAction(draft.id))} loading={busy === "reject-stage"} disabled={busy !== ""}>رفض</Button></div>}
        {automation.stageDecision === "undone" && <p><span>تم التراجع عن تحديث المرحلة</span>{automation.previousStage && <span className="text-muted"> <span>(كانت:</span> {leadStageNames[automation.previousStage]})</span>}</p>}
        {automation.stageDecision === "rejected" && <p>تم رفض اقتراح المرحلة</p>}
        {automation.evidence && <p dir="auto"><span>الدليل:</span> {automation.evidence}</p>}
        {appointment && appointment.status !== "none" && <div className="flex flex-wrap items-center gap-2">
          <p>{({ booked: "تم حجز الزيارة", draft: "الموعد يحتاج مراجعة", unassigned: "العميل غير مسند", conflict: "الموعد يتعارض مع حجز آخر", undone: "تم التراجع عن الحجز التلقائي" })[appointment.status]}</p>
          {appointment.status === "booked" && (appointment.visitId || appointment.appointmentId) && <a className="link" href={appointment.visitId ? `/calendar?officeVisit=${appointment.visitId}` : `/calendar?appointment=${appointment.appointmentId}`}>فتح الموعد</a>}
          {appointment.status === "booked" && linkedAppointment && <span className="text-muted">{appointmentSyncLabels[linkedAppointment.syncStatus] || linkedAppointment.syncStatus}</span>}
          {appointment.status === "booked" && <Button size="sm" variant="ghost" onClick={() => run("undo-booking", () => undoAutomaticBookingAction(draft.id))} loading={busy === "undo-booking"} disabled={busy !== ""}><RotateCcw size={13} />التراجع عن الحجز</Button>}
          {appointment.status !== "booked" && appointment.status !== "undone" && <a className="link" href={`/calendar?${appointmentQuery}`}>مراجعة الموعد</a>}
        </div>}
      </div>}
      {listings.length > 0 && <div className="mb-3 space-y-2"><p className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Building2 size={14} />الوحدات المستخدمة في الرد — تحقق من البيانات</p>{listings.map((listing) => listing && <div key={listing.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-line bg-surface px-3 py-2 text-xs"><span className="font-semibold" dir="ltr">{listing.externalId}</span><span>{listing.neighborhood}</span><span>{formatNumber(listing.bedrooms)} غرف · {formatNumber(listing.area)} م²</span><span className="font-semibold text-accent">{formatMoney(listing.price)}</span><Badge tone={listing.status === "available" ? "green" : "red"}>{listing.status === "available" ? "متاحة" : "غير متاحة"}</Badge></div>)}</div>}
      {!!draft.knowledgeIds?.length && <div className="mb-3 space-y-1 text-xs"><p className="font-semibold text-muted">مصادر المعرفة المستخدمة</p>
        {draft.knowledgeIds.map(id => { const entry = state.knowledge.find(item => item.id === id); return entry && <details key={id} className="rounded border border-line bg-surface p-2"><summary className="cursor-pointer">{entry.title}</summary><p className="mt-2 whitespace-pre-wrap" dir="auto">{entry.content}</p></details>; })}</div>}
      <label htmlFor={`draft-${draft.id}`} className="sr-only">نص المسودة</label><textarea id={`draft-${draft.id}`} className="field min-h-[120px] bg-surface leading-7" value={text} onChange={(event) => setText(event.target.value)} disabled={!pending || busy !== ""} dir="auto" />
      <div className="mt-1 flex justify-between text-xs text-muted"><span>{edited ? "تم تعديل النص؛ سيُحفظ التصحيح كدرس مقترح." : "اعتمد النص كما هو أو عدّله قبل الإرسال."}</span><span className="tabular">{formatNumber(text.length)} / ٤٠٠٠</span></div>
      {draft.failureReason && <p className="mt-3 flex items-start gap-2 rounded bg-danger-pale p-3 text-xs text-danger"><CircleAlert size={16} />{draft.failureReason}</p>}
      {pending && <div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => run("approve", () => approveDraftAction(draft.id, text))} loading={busy === "approve"} disabled={!text.trim() || busy !== ""}><Check size={16} />{edited ? "تعديل وإرسال" : "اعتماد وإرسال"}<Send size={14} /></Button><Button variant="secondary" onClick={() => setRejectOpen((current) => !current)} disabled={busy !== ""} aria-expanded={rejectOpen}><Ban size={15} />رفض المسودة</Button>{takeover && <Button variant="ghost" onClick={() => run("takeover", () => setConversationModeAction(draft.conversationId, "human"))} loading={busy === "takeover"} disabled={busy !== ""}><UserRoundCheck size={16} />تولي المحادثة</Button>}</div>}
      {pending && rejectOpen && <div className="mt-3 rounded-md border border-line bg-surface-2 p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="field-label">سبب الرفض (اختياري)</span>
            <select className="field min-h-[38px] text-sm" value={reasonCode} onChange={(event) => setReasonCode(event.target.value as RejectionReasonCode | "")}>
              <option value="">بدون سبب محدد</option>
              {rejectionReasons.map((code) => <option key={code} value={code}>{rejectionReasonLabels[code]}</option>)}
            </select>
          </label>
          <label className="block"><span className="field-label">ملاحظة للمراجعين (اختياري)</span>
            <input className="field min-h-[38px] text-sm" maxLength={500} value={reasonNote} onChange={(event) => setReasonNote(event.target.value)} />
          </label>
        </div>
        <label className="mt-3 block"><span className="field-label">الرد الصحيح (اختياري)</span>
          <textarea className="field min-h-[80px] text-sm" maxLength={4000} value={correctedReply} onChange={(event) => setCorrectedReply(event.target.value)} placeholder="اكتب الرد الصحيح الذي كان يجب إرساله…" dir="auto" />
          <span className="field-hint">سيُحفظ التصحيح كمقترح درس بانتظار اعتماد المدير.</span>
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void run("reject", () => rejectDraftAction(draft.id, { reasonCode: reasonCode || undefined, reasonNote: reasonNote.trim() || undefined, correctedReply: correctedReply.trim() || undefined }))} loading={busy === "reject"} disabled={busy !== ""}><Ban size={14} />تأكيد الرفض</Button>
          <Button variant="ghost" size="sm" onClick={() => setRejectOpen(false)} disabled={busy !== ""}>إلغاء</Button>
        </div>
      </div>}
      {!pending && draft.reviewerId && <p className="mt-3 text-xs text-muted">راجعها {state.users.find((user) => user.id === draft.reviewerId)?.name || "عضو الفريق"} {draft.reviewedAt ? relativeTime(draft.reviewedAt) : ""}{draft.reviewerAction === "edited" ? " · عُدّلت قبل الإرسال" : ""}</p>}
    </div>
  </section></LocalizedTree>;
}
