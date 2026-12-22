"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { UserPlus } from "lucide-react";
import type { AssignmentHistoryEntry, Conversation, Lead, User } from "@/server/db/types";
import { assignmentStatus } from "@/server/auth/access";
import { assignLeadAction } from "@/server/actions/leads";
import { assignConversationAction } from "@/server/actions/conversations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatTime, relativeTime } from "@/lib/utils";

type AssignableRecord = Lead | Conversation;

// Compact assignment status line: status, assigned agent, assignment date/time, assigner.
export function AssignmentSummary({ record, users }: { record: AssignableRecord; users: User[] }) {
  const status = assignmentStatus(record);
  const agent = users.find((item) => item.id === record.assigneeId);
  const assigner = users.find((item) => item.id === record.assignedBy);
  return <LocalizedTree><div className="space-y-1.5 text-xs text-ink-soft">
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone={status === "assigned" ? "green" : "amber"}>{status === "assigned" ? "مسند" : "بانتظار الإسناد"}</Badge>
      {status === "unassigned" && <span className="text-amber">لم يُسند بعد — في قائمة المدير حتى يتم الإسناد.</span>}
    </div>
    {status === "assigned" && <p>{`المسؤول: ${agent?.name || "غير معروف"}`}</p>}
    {record.assignedAt && <p>{`تاريخ الإسناد: ${formatDate(record.assignedAt)} · ${formatTime(record.assignedAt)}`} <span className="text-faint">{`(${relativeTime(record.assignedAt)})`}</span></p>}
    {assigner && <p>{`أسنده: ${assigner.name}`}</p>}
  </div></LocalizedTree>;
}

// Assignment history kept on the record itself (bounded, newest last).
export function AssignmentHistory({ history, users }: { history?: AssignmentHistoryEntry[]; users: User[] }) {
  if (!history?.length) return null;
  const entries = [...history].reverse().slice(0, 10);
  return <LocalizedTree><div>
    <h4 className="mb-2 text-xs font-semibold text-muted">تاريخ الإسناد</h4>
    <div className="space-y-2">{entries.map((entry, index) => {
      const actor = users.find((item) => item.id === entry.assignedBy);
      const to = users.find((item) => item.id === entry.toAssigneeId);
      const from = users.find((item) => item.id === entry.fromAssigneeId);
      return <div key={`${entry.assignedAt}-${index}`} className="border-s-2 border-line ps-3 text-xs">
        <p className="font-semibold">{to ? `إسناد إلى ${to.name}` : from ? `إلغاء إسناد — كان إلى ${from.name}` : "إلغاء إسناد"}</p>
        <p className="mt-0.5 text-muted">{`بواسطة ${actor?.name || "النظام"} · ${relativeTime(entry.assignedAt)}`}</p>
      </div>;
    })}</div>
  </div></LocalizedTree>;
}

// Admin-only "Assign Agent" control for lead and chat detail views:
// opens a dropdown of active sales agents, then a confirm step before saving.
// Unassigning routes through the same actions with a null assignee.
export function AssignAgentControl({ recordType, recordId, isAssigned, recordLabel, agents }: {
  recordType: "lead" | "conversation";
  recordId: string;
  isAssigned: boolean;
  recordLabel: string;
  agents: User[];
}) {
  const router = useRouter(); const { toast } = useToast();
  const [pendingAgent, setPendingAgent] = useState<User | null>(null);
  const [unassignOpen, setUnassignOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirmAssign() {
    if (!pendingAgent) return;
    setBusy(true);
    const result = recordType === "lead" ? await assignLeadAction(recordId, pendingAgent.id) : await assignConversationAction(recordId, pendingAgent.id);
    setBusy(false); setPendingAgent(null);
    toast(result.message, !result.ok);
    if (result.ok) router.refresh();
  }

  async function confirmUnassign() {
    setBusy(true);
    const result = recordType === "lead" ? await assignLeadAction(recordId, null) : await assignConversationAction(recordId, null);
    setBusy(false); setUnassignOpen(false);
    toast(result.message, !result.ok);
    if (result.ok) router.refresh();
  }

  return <LocalizedTree>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="secondary" size="sm"><UserPlus size={14} />{isAssigned ? "إعادة الإسناد" : "إسناد مسؤول"}</Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="dropdown-content w-[230px] p-1" align="end" sideOffset={6}>
          {agents.map((agent) => <DropdownMenu.Item key={agent.id} className="dropdown-item" onSelect={() => setPendingAgent(agent)}>
            <span className="avatar">{agent.initials}</span><span className="min-w-0 flex-1 truncate">{agent.name}</span>
          </DropdownMenu.Item>)}
          {!agents.length && <p className="px-3 py-2 text-xs text-muted">لا يوجد مسؤولو مبيعات نشطون.</p>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    {isAssigned && <Button variant="ghost" size="sm" onClick={() => setUnassignOpen(true)}>إلغاء الإسناد</Button>}

    <Modal open={Boolean(pendingAgent)} onOpenChange={(open) => { if (!open && !busy) setPendingAgent(null); }} title="تأكيد الإسناد" description={`إسناد ${recordLabel} إلى ${pendingAgent?.name || ""}؟`}
      footer={<><Button variant="secondary" onClick={() => setPendingAgent(null)} disabled={busy}>رجوع</Button><Button onClick={() => void confirmAssign()} loading={busy}>تأكيد الإسناد</Button></>}>
      <p className="text-sm leading-6 text-ink-soft">سيصل إشعار فوري للمسؤول المسند، ويُسجَّل الحدث في سجل التدقيق. سيصبح {recordLabel} ظاهرًا في قائمته فقط.</p>
    </Modal>
    <Modal open={unassignOpen} onOpenChange={(open) => { if (!open && !busy) setUnassignOpen(false); }} title="تأكيد إلغاء الإسناد" description={`سيعود ${recordLabel} إلى قائمة غير المسند لدى المدير.`}
      footer={<><Button variant="secondary" onClick={() => setUnassignOpen(false)} disabled={busy}>رجوع</Button><Button variant="danger" onClick={() => void confirmUnassign()} loading={busy}>تأكيد الإلغاء</Button></>}>
      <p className="text-sm leading-6 text-ink-soft">لن يظهر {recordLabel} لدى مسؤول المبيعات المسند حاليًا حتى يُسند من جديد.</p>
    </Modal>
  </LocalizedTree>;
}
