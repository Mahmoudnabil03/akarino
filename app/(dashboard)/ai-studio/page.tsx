import { AiStudioWorkspace } from "@/components/ai-studio/ai-studio-workspace";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";

export const dynamic = "force-dynamic";
export const metadata = { title: "تدريب الوكيل" };

export default async function AiStudioPage() {
  const user = await requireUser();
  const state = await getAppState(user);
  return <ServerLocalized><AiStudioWorkspace state={state} user={user} /></ServerLocalized>;
}
