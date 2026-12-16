"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Building2, Check, CircleAlert, PencilLine, Send, ShieldAlert, UserRoundCheck } from "lucide-react";
import type { AppState, ReplyDraft } from "@/server/db/types";
import { approveDraftAction, rejectDraftAction, setConversationModeAction } from "@/server/actions/conversations";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { draftStatusLabels, formatMoney, formatNumber, intentLabels, reasonLabels, relativeTime } from "@/lib/utils";
import { LocalizedTree } from "@/components/i18n/localized-tree";

export function DraftReviewCard({ draft, state, takeover = true, onDone }: { draft: ReplyDraft; state: AppState; takeover?: boolean; onDone?: () => void }) {
  const router = useRouter(); const { toast } = useToast();
  const [text, setText] = useState(draft.finalText || draft.text); const [busy, setBusy] = useState("");
  const listings = draft.listingIds.map((id) => state.listings.find((item) => item.id === id)).filter(Boolean);
  const edited = text.trim() !== draft.text;
  const pending = draft.status === "pending";

  async function run(key: string, action: () => Promise<{ ok: boolean; message: string }>) {
    setBusy(key); const result = await action(); setBusy(""); toast(result.message, !result.ok);
    if (result.ok || draft.status === "pending") { router.refresh(); if (result.ok) onDone?.(); }
  }

  return <LocalizedTree><section className="border border-[#e6c993] bg-[#fffdf8]" aria-label="مراجعة مسودة الذكاء الاصطناعي">
    <div className="flex flex-wrap items-center gap-2 border-b border-[#ecdfc7] px-4 py-3"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f3e4c8] text-[#9a681f]"><PencilLine size={15} /></span><h3 className="text-sm">مسودة الوكيل</h3><Badge tone={draft.status === "pending" ? "amber" : draft.status === "sent" ? "green" : draft.status === "failed" ? "red" : "neutral"}>{draftStatusLabels[draft.status]}</Badge><span className="text-xs text-[#63716d]">{intentLabels[draft.intent] || draft.intent} · ثقة {formatNumber(Math.round(draft.confidence * 100))}٪ · {relativeTime(draft.createdAt)}</span></div>
    {draft.reasonCodes.length > 0 && <div className="flex flex-wrap gap-2 border-b border-[#ecdfc7] bg-[#fbf2df] px-4 py-2">{draft.reasonCodes.map((reason) => <Badge key={reason} tone="amber"><ShieldAlert size={12} />{reasonLabels[reason]}</Badge>)}</div>}
    <div className="p-4">
      {listings.length > 0 && <div className="mb-3 space-y-2"><p className="flex items-center gap-1.5 text-xs font-semibold text-[#63716d]"><Building2 size={14} />الوحدات المستخدمة في الرد — تحقق من البيانات</p>{listings.map((listing) => listing && <div key={listing.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-[#e2e8e3] bg-white px-3 py-2 text-xs"><span className="font-semibold" dir="ltr">{listing.externalId}</span><span>{listing.neighborhood}</span><span>{formatNumber(listing.bedrooms)} غرف · {formatNumber(listing.area)} م²</span><span className="font-semibold text-[#247568]">{formatMoney(listing.price)}</span><Badge tone={listing.status === "available" ? "green" : "red"}>{listing.status === "available" ? "متاحة" : "غير متاحة"}</Badge></div>)}</div>}
      <label htmlFor={`draft-${draft.id}`} className="sr-only">نص المسودة</label><textarea id={`draft-${draft.id}`} className="field min-h-[120px] bg-white leading-7" value={text} onChange={(event) => setText(event.target.value)} disabled={!pending || busy !== ""} dir="auto" />
      <div className="mt-1 flex justify-between text-[11px] text-[#63716d]"><span>{edited ? "تم تعديل النص؛ سيُحفظ التصحيح كدرس مقترح." : "اعتمد النص كما هو أو عدّله قبل الإرسال."}</span><span className="tabular">{formatNumber(text.length)} / ٤٠٠٠</span></div>
      {draft.failureReason && <p className="mt-3 flex items-start gap-2 rounded bg-[#fbeaea] p-3 text-xs text-[#a13e3e]"><CircleAlert size={16} />{draft.failureReason}</p>}
      {pending && <div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => run("approve", () => approveDraftAction(draft.id, text))} loading={busy === "approve"} disabled={!text.trim() || busy !== ""}><Check size={16} />{edited ? "تعديل وإرسال" : "اعتماد وإرسال"}<Send size={14} /></Button><Button variant="secondary" onClick={() => run("reject", () => rejectDraftAction(draft.id))} loading={busy === "reject"} disabled={busy !== ""}><Ban size={15} />رفض المسودة</Button>{takeover && <Button variant="ghost" onClick={() => run("takeover", () => setConversationModeAction(draft.conversationId, "human"))} loading={busy === "takeover"} disabled={busy !== ""}><UserRoundCheck size={16} />تولي المحادثة</Button>}</div>}
      {!pending && draft.reviewerId && <p className="mt-3 text-xs text-[#63716d]">راجعها {state.users.find((user) => user.id === draft.reviewerId)?.name || "عضو الفريق"} {draft.reviewedAt ? relativeTime(draft.reviewedAt) : ""}{draft.reviewerAction === "edited" ? " · عُدّلت قبل الإرسال" : ""}</p>}
    </div>
  </section></LocalizedTree>;
}
