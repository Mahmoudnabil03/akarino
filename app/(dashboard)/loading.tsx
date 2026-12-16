import { ServerLocalized } from "@/components/i18n/server-localized";

export default function DashboardLoading() {
  return <ServerLocalized><div className="page" aria-label="جارٍ تحميل مساحة العمل"><div className="h-8 w-56 animate-pulse rounded bg-[#dce3df]" /><div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-[#e7ece8]" /><div className="mt-8 grid gap-4 md:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-40 animate-pulse border border-line bg-white" />)}</div></div></ServerLocalized>;
}
