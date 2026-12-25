"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPlaceholderContactName } from "@/lib/contact-names";
import { requireUser } from "@/server/auth/session";
import { canAccessConversation, hasGlobalLeadAccess } from "@/server/auth/access";
import { enrichMetaContactProfile, isMetaProfileProvider } from "@/server/channels/meta/profile";
import { readStore } from "@/server/db/repository";
import { actionError, actionOk, type ActionResult } from "./result";

const contactIdSchema = z.string().trim().min(1).max(120);

// Fetches the real Messenger/Instagram profile name for a contact that still shows a channel
// placeholder (for example the existing contacts created before profile lookup existed).
export async function refreshContactProfileAction(contactId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const id = contactIdSchema.parse(contactId);
    const store = await readStore();
    const contact = store.contacts.find((item) => item.id === id);
    if (!contact) throw new Error("العميل غير موجود.");
    const conversation = store.conversations
      .filter((item) => item.contactId === contact.id)
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))[0];
    const lead = store.leads.find((item) => item.contactId === contact.id);
    const allowed = hasGlobalLeadAccess(user)
      || (conversation ? canAccessConversation(user, conversation) : false)
      || Boolean(lead?.assigneeId && lead.assigneeId === user.id);
    if (!allowed) throw new Error("ليست لديك صلاحية للوصول إلى هذا العميل.");
    if (!conversation || !isMetaProfileProvider(conversation.provider)) {
      return { ok: false, message: "تحديث الاسم متاح لعملاء Messenger وInstagram فقط." };
    }
    if (!isPlaceholderContactName(contact.name)) return actionOk("اسم العميل محدث بالفعل.");

    const result = await enrichMetaContactProfile(conversation.provider, contact.username, { force: true });
    if (result.updated || result.reason === "already_named") {
      revalidatePath("/inbox");
      return actionOk(result.updated ? "تم تحديث اسم العميل من ميتا." : "اسم العميل محدث بالفعل.");
    }
    if (result.reason === "channel_not_connected") return { ok: false, message: "قناة Meta غير متصلة." };
    if (result.reason === "profile_unavailable") return { ok: false, message: "تعذر جلب اسم العميل من ميتا. تأكد من صلاحيات الصفحة." };
    return { ok: false, message: "تعذر تحديث اسم العميل." };
  } catch (error) { return actionError(error); }
}
