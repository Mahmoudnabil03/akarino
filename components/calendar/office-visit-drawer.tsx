"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Save, XCircle } from "lucide-react";
import type { AppState, OfficeVisit } from "@/server/db/types";
import { closeOfficeVisitAction, saveOfficeVisitAction } from "@/server/actions/office-visits";
import { officeDateTimeToIso, officeInputValue } from "@/lib/office-reminders";
import { Drawer } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { LocalizedTree } from "@/components/i18n/localized-tree";

export function OfficeVisitDrawer({ state, visit, open, onOpenChange, userId, contactId, conversationId, initialTime }: {
  state: AppState; visit?: OfficeVisit; open: boolean; onOpenChange: (open: boolean) => void;
  userId: string; contactId?: string; conversationId?: string; initialTime: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const form = new FormData(event.currentTarget);
      const result = await saveOfficeVisitAction({
        contactId: form.get("contactId"), agentId: form.get("agentId"),
        conversationId: visit?.conversationId || conversationId,
        location: form.get("location"), notes: form.get("notes"), durationMinutes: Number(form.get("durationMinutes")),
        start: officeDateTimeToIso(String(form.get("start")), state.organization.timezone),
      }, visit?.id);
      if (!result.ok) { setError(result.message); return; }
      toast(result.message); onOpenChange(false); router.refresh();
    } catch { setError("تعذر حفظ زيارة المكتب. تحقق من الوقت وحاول مرة أخرى."); }
    finally { setBusy(false); }
  }
  async function close(status: "completed" | "cancelled") {
    if (!visit) return;
    setBusy(true); setError("");
    try {
      const result = await closeOfficeVisitAction(visit.id, status);
      if (!result.ok) { setError(result.message); return; }
      toast(result.message); onOpenChange(false); router.refresh();
    } catch { setError("تعذر تحديث زيارة المكتب."); }
    finally { setBusy(false); }
  }
  return <LocalizedTree><Drawer open={open} onOpenChange={onOpenChange} title={visit ? "زيارة المكتب" : "إضافة زيارة مكتب"}
    description="يُرسل تذكير داخل عقارينو للمسؤول صباح يوم الزيارة."
    footer={<>{visit?.status === "confirmed" && <><Button variant="danger" loading={busy} onClick={() => void close("cancelled")}><XCircle size={15} />إلغاء الزيارة</Button><Button variant="secondary" loading={busy} onClick={() => void close("completed")}><Check size={15} />تمت الزيارة</Button></>}
      {(!visit || visit.status === "confirmed") && <Button type="submit" form="office-visit-form" loading={busy}><Save size={15} />حفظ الزيارة</Button>}</>}>
    <form id="office-visit-form" onSubmit={save} className="space-y-4" key={visit?.id || initialTime}>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <label className="block"><span className="field-label">العميل</span><select className="field" name="contactId" required defaultValue={visit?.contactId || contactId || ""}>
        <option value="" disabled>اختر العميل</option>{state.contacts.map(contact => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
      </select></label>
      <label className="block"><span className="field-label">المسؤول عن الزيارة</span><select className="field" name="agentId" required defaultValue={visit?.agentId || userId}>
        {state.users.filter(user => user.active).map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
      </select></label>
      <label className="block"><span className="field-label">وقت الزيارة</span><input className="field" name="start" type="datetime-local" required defaultValue={visit ? officeInputValue(new Date(visit.start), state.organization.timezone) : initialTime} /></label>
      <p className="text-xs text-muted">التوقيت المحلي للمكتب · {state.organization.timezone}</p>
      <label className="block"><span className="field-label">المدة بالدقائق</span><input className="field" type="number" name="durationMinutes" min={15} max={240} required defaultValue={visit?.durationMinutes || 30} /></label>
      <label className="block"><span className="field-label">موقع المكتب</span><input className="field" name="location" required maxLength={200} defaultValue={visit?.location || state.organization.name} /></label>
      <label className="block"><span className="field-label">ملاحظات الزيارة</span><textarea className="field" name="notes" maxLength={2000} defaultValue={visit?.notes} /></label>
    </form>
  </Drawer></LocalizedTree>;
}
