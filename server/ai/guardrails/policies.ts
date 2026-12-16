import type { Conversation, Provider } from "@/server/db/types";

export function replyWindowState(conversation: Conversation, at = new Date()): { allowed: boolean; reason?: string } {
  if (conversation.type === "comment") return { allowed: true };
  if (conversation.provider === "simulator" || conversation.provider === "youtube") return { allowed: true };
  if (!conversation.replyWindowEndsAt) return { allowed: false, reason: "لا توجد نافذة رد مفتوحة من مزود القناة." };
  if (new Date(conversation.replyWindowEndsAt) <= at) return { allowed: false, reason: "انتهت نافذة الرد المسموحة لهذه القناة." };
  return { allowed: true };
}

export function providerCapability(provider: Provider, operation: "private_reply" | "public_reply"): { supported: boolean; reason?: string } {
  if (provider === "youtube" && operation === "private_reply") return { supported: false, reason: "YouTube لا يوفر رسائل خاصة عبر هذا التكامل. استخدم تحويلًا آمنًا لقناة خاصة." };
  if (provider === "tiktok") return { supported: false, reason: "صلاحيات TikTok الرسمية غير متصلة أو غير ممنوحة." };
  return { supported: true };
}

export function canReview(role: string): boolean {
  return ["admin", "manager", "agent"].includes(role);
}

export function canManageOrganization(role: string): boolean {
  return role === "admin";
}
