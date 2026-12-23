"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { NotebookPen } from "lucide-react";
import type { Message, User } from "@/server/db/types";
import { addInternalNoteAction } from "@/server/actions/conversations";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n/i18n-provider";
import { LocalizedTree } from "@/components/i18n/localized-tree";

export function InternalNotes({ conversationId, messages, users }: { conversationId: string; messages: Message[]; users: User[] }) {
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const router = useRouter();
  const { language } = useI18n();
  const notes = messages.filter(item => item.conversationId === conversationId && item.kind === "note").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.trim() || status === "saving") return;
    setStatus("saving");
    try {
      const result = await addInternalNoteAction(conversationId, draft);
      if (!result.ok) { setStatus("error"); return; }
      setDraft(""); setStatus("saved"); router.refresh();
    } catch { setStatus("error"); }
  }
  const date = new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });
  return <LocalizedTree><section className="border-b border-line p-4">
    <h3 className="mb-2 flex items-center gap-2 text-sm"><NotebookPen size={16} />ملاحظات داخلية</h3>
    <p className="mb-3 text-xs text-muted">تظهر هذه الملاحظات للفريق فقط.</p>
    <form onSubmit={save} className="space-y-2">
      <label className="field-label" htmlFor={`note-${conversationId}`}>ملاحظة داخلية</label>
      <textarea id={`note-${conversationId}`} className="field min-h-20" dir="auto" maxLength={2000} value={draft} onChange={event => { setDraft(event.target.value); setStatus("idle"); }} />
      <Button type="submit" size="sm" variant="secondary" disabled={!draft.trim()} loading={status === "saving"}>حفظ الملاحظة</Button>
      <p role="status" className={status === "error" ? "text-xs text-danger" : "text-xs text-muted"}>{status === "saved" ? "حُفظت الملاحظة." : status === "error" ? "تعذر حفظ الملاحظة. حاول مرة أخرى." : ""}</p>
    </form>
    <div className="mt-3 space-y-2">{notes.map(note => <article key={note.id} className="rounded border border-amber-line bg-amber-pale p-3">
      <p className="whitespace-pre-wrap break-words text-sm" dir="auto" data-translate-exact>{note.text}</p>
      <p className="mt-2 text-xs text-amber-ink">{users.find(user => user.id === note.authorId)?.name || "النظام"} · <time dateTime={note.createdAt}>{date.format(new Date(note.createdAt))}</time></p>
    </article>)}
    {!notes.length && <p className="text-xs text-muted">لا توجد ملاحظات بعد.</p>}</div>
  </section></LocalizedTree>;
}
