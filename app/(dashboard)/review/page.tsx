import Link from "next/link";
import { Plus, ShieldCheck } from "lucide-react";
import { ReviewWorkspace } from "@/components/review/review-workspace";
import { PageHeader } from "@/components/ui/page-header";
import { getAppState } from "@/server/db/repository";
import { formatNumber } from "@/lib/utils";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { runWithLanguage } from "@/lib/i18n/server-language";
import { getLanguage } from "@/lib/i18n/language";
import { requireUser } from "@/server/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "مراجعة الردود" };

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ draft?: string; status?: string }> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const state = await getAppState(user);
  const pending = state.drafts.filter((draft) => draft.status === "pending").length;
  const language = await getLanguage();
  return runWithLanguage(language, () => <ServerLocalized><div className="p-5 sm:p-6"><PageHeader title="مراجعة الردود" description={`${formatNumber(pending)} مسودات تنتظر قرارًا بشريًا. لا يغادر أي رد ذكي قبل التحقق والاعتماد.`} actions={<><div className="hidden items-center gap-2 text-xs text-muted sm:flex"><ShieldCheck size={16} className="text-accent" />الإرسال التلقائي متوقف</div>{user.role === "admin" && <Link href="/inbox?simulator=true" className="btn btn-primary"><Plus size={16} />رسالة تجريبية</Link>}</>} /><ReviewWorkspace state={state} initialDraftId={params.draft} initialStatus={params.status} /></div></ServerLocalized>);
}
