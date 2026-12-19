import type { Provider } from "@/server/db/types";
import { messengerAdapter, instagramAdapter, whatsappAdapter } from "./meta";
import { simulatorAdapter } from "./simulator";
import { tiktokAdapter } from "./tiktok";
import { youtubeAdapter } from "./youtube";
import type { ChannelAdapter } from "./types";

export function getChannelAdapter(provider: Provider): ChannelAdapter {
  const adapters: Record<Provider, ChannelAdapter> = {
    simulator: simulatorAdapter, whatsapp: whatsappAdapter, messenger: messengerAdapter, instagram: instagramAdapter, tiktok: tiktokAdapter, youtube: youtubeAdapter,
  };
  return adapters[provider];
}

export * from "./types";
