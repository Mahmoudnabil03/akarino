"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircleMore, Play, ShieldCheck } from "lucide-react";
import type { Conversation } from "@/server/db/types";
import { simulateIncomingAction } from "@/server/actions/conversations";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { LocalizedTree } from "@/components/i18n/localized-tree";

const samples = [
  "عايز شقة للإيجار في التجمع ٣ غرف وميزانيتي ٣٥ ألف",
  "عايز شقة للبيع في زايد غرفتين بمقدم ١ مليون",
  "ممكن خصم؟ آخرها ١٨ ألف وأدفع ٣ شهور قدام",
  "عايز أكلم مسؤول من الشركة",
];

export function SimulatorModal({ open, onOpenChange, currentConversation, startWithCurrent = false, onConversation }: { open: boolean; onOpenChange: (open: boolean) => void; currentConversation?: Conversation; startWithCurrent?: boolean; onConversation: (id: string) => void }) {
  const router = useRouter(); const { toast } = useToast();
  const [target, setTarget] = useState<"new" | "current">(startWithCurrent && currentConversation ? "current" : "new"); const [name, setName] = useState("عميل تجريبي"); const [type, setType] = useState<"private" | "comment">("private"); const [text, setText] = useState(samples[0]); const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setLoading(true);
    const result = await simulateIncomingAction({ conversationId: target === "current" ? currentConversation?.id : undefined, name, text, type: target === "current" ? currentConversation?.type : type });
    setLoading(false); toast(result.message, !result.ok);
    if (result.ok && result.id) { onConversation(result.id); onOpenChange(false); router.replace(`/inbox?conversation=${result.id}`); router.refresh(); }
  }

  return <LocalizedTree><Modal open={open} onOpenChange={onOpenChange} title="محاكي رسالة العميل" description="اختبار كامل لدورة الاستقبال والتوليد والمراجعة من دون أي حساب خارجي." footer={<><Button variant="secondary" onClick={() => onOpenChange(false)}>إلغاء</Button><Button form="simulator-form" type="submit" loading={loading}><Play size={16} />إرسال إلى صندوق الوارد</Button></>}>
    <form id="simulator-form" onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setTarget("new")} className={`rounded-lg border p-3 text-right ${target === "new" ? "border-[#247568] bg-[#e1ece8]" : "border-line"}`}><span className="block text-sm font-semibold">محادثة جديدة</span><span className="mt-1 block text-xs text-[#63716d]">عميل جديد عبر المحاكي</span></button><button type="button" disabled={!currentConversation} onClick={() => setTarget("current")} className={`rounded-lg border p-3 text-right disabled:opacity-40 ${target === "current" ? "border-[#247568] bg-[#e1ece8]" : "border-line"}`}><span className="block text-sm font-semibold">المحادثة الحالية</span><span className="mt-1 block text-xs text-[#63716d]">اختبار السياق وإبطال المسودة</span></button></div>
      {target === "new" ? <div className="grid grid-cols-2 gap-4"><div><label className="field-label" htmlFor="sim-name">اسم العميل</label><input id="sim-name" className="field" value={name} onChange={(event) => setName(event.target.value)} required /></div><div><label className="field-label" htmlFor="sim-type">نوع الرسالة</label><select id="sim-type" className="field" value={type} onChange={(event) => setType(event.target.value as "private" | "comment")}><option value="private">رسالة خاصة</option><option value="comment">تعليق عام</option></select></div></div> : <div className="rounded-md bg-[#f5f7f5] p-3 text-xs text-[#63716d]">ستصل الرسالة إلى القناة الحالية ({currentConversation?.provider}). استخدم محادثة على المحاكي لاختبار الإرسال الناجح؛ القنوات غير المرتبطة ستظهر فشلًا حقيقيًا.</div>}
      <div><label className="field-label" htmlFor="sim-text">نص رسالة العميل</label><textarea id="sim-text" className="field min-h-[120px] leading-7" value={text} onChange={(event) => setText(event.target.value)} maxLength={4000} required dir="auto" /></div>
      <div><p className="field-label">سيناريوهات سريعة</p><div className="flex flex-wrap gap-2">{samples.map((sample, index) => <button type="button" key={sample} onClick={() => setText(sample)} className="rounded-full border border-line bg-white px-3 py-1.5 text-xs text-[#4e5e59] hover:bg-[#e1ece8]">{["بحث إيجار", "بحث بيع", "تفاوض", "طلب مسؤول"][index]}</button>)}</div></div>
      <div className="flex gap-3 rounded-md border border-[#c7ded6] bg-[#eef5f1] p-3 text-xs leading-6 text-[#44635a]"><ShieldCheck size={18} className="mt-1 flex-none text-[#247568]" /><p>لن تُرسل أي رسالة للعميل تلقائيًا. المحاكي يجهز مسودة مصرية، ثم تحتاج إلى اعتمادها من صندوق الوارد أو طابور المراجعة.</p></div>
      <div className="flex items-center gap-2 text-xs text-[#63716d]"><MessageCircleMore size={15} />كل أحداث المحاكي موثقة ومميزة عن بيانات العملاء الحقيقية.</div>
    </form>
  </Modal></LocalizedTree>;
}
