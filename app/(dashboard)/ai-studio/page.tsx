import { env } from "@/lib/env";
import { AiStudioWorkspace } from "@/components/ai-studio/ai-studio-workspace";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { modelRuntimeAvailable } from "@/server/ai/workers-model";
import { ServerLocalized } from "@/components/i18n/server-localized";

export const dynamic = "force-dynamic";
export const metadata = { title: "تدريب الوكيل" };

export default async function AiStudioPage() {
  const user = await requireUser();
  const state = await getAppState(user);
  // Live-model evaluation needs both the feature flag and a Workers AI binding in this runtime.
  const liveEvaluationAvailable = env.aiLiveEvaluation && modelRuntimeAvailable();
  return <ServerLocalized><AiStudioWorkspace state={state} user={user} liveEvaluationAvailable={liveEvaluationAvailable} /></ServerLocalized>;
}
