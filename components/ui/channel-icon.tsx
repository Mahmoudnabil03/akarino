"use client";

import { Camera, MessagesSquare, MessageCircle, MessageCircleMore, Play, Music2 } from "lucide-react";
import type { Provider } from "@/server/db/types";
import { providerLabels } from "@/lib/utils";
import { useI18n } from "@/components/i18n/i18n-provider";
import { translateText } from "@/lib/i18n/translate";

export function ChannelIcon({ provider, size = 16 }: { provider: Provider; size?: number }) {
  const { language } = useI18n();
  const label = translateText(providerLabels[provider], language);
  if (provider === "whatsapp") return <MessageCircle size={size} aria-label={label} />;
  if (provider === "instagram") return <Camera size={size} aria-label={label} />;
  if (provider === "youtube") return <Play size={size} aria-label={label} />;
  if (provider === "tiktok") return <Music2 size={size} aria-label={label} />;
  if (provider === "messenger") return <MessagesSquare size={size} aria-label={label} />;
  return <MessageCircleMore size={size} aria-label={label} />;
}
