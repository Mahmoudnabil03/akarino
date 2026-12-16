import Link from "next/link";
import { ServerLocalized } from "@/components/i18n/server-localized";

export default function NotFound() {
  return <ServerLocalized><main className="flex min-h-dvh items-center justify-center p-6"><div className="text-center"><p className="font-display text-6xl font-semibold text-[#247568]">٤٠٤</p><h1 className="mt-4">هذه الصفحة غير موجودة</h1><p className="mt-2 text-[#63716d]">ارجع إلى مكتب اليوم لمتابعة العمل.</p><Link href="/today" className="btn btn-primary mt-6">العودة إلى اليوم</Link></div></main></ServerLocalized>;
}
