/* eslint-disable @next/next/no-img-element -- remote architectural photography is decorative and lazily painted */
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { LoginForm } from "./login-form";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { env, hasFirebaseAuth } from "@/lib/env";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/today");
  const demoMode = env.isDemo && !hasFirebaseAuth;
  return <ServerLocalized><main className="grid min-h-dvh bg-white lg:grid-cols-[1.05fr_.95fr]">
    <section className="flex items-center justify-center px-6 py-12 sm:px-12 lg:px-20">
      <div className="w-full max-w-[430px]">
        <div className="mb-12 flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="brand-mark" aria-hidden="true"><i className="!bg-[#88b9ab]" /><i /><i className="!bg-[#247568]" /></span><span><span className="block font-display text-[26px] font-semibold text-[#173f3b]">عقارينو</span><span className="block text-xs text-[#63716d]">مكتب المبيعات العقارية</span></span></div><LanguageSwitch /></div>
        <h1 className="text-[30px] leading-[1.45]">أهلًا بعودتك.</h1><p className="mt-3 text-[15px] text-[#63716d]">سجّل الدخول لمراجعة الردود، متابعة العملاء، وإدارة معاينات فريقك.</p>
        <LoginForm demoMode={demoMode} demoEmail={demoMode ? "admin@akarino.demo" : ""} demoPassword={demoMode ? env.demoPassword : ""} firebaseEnabled={hasFirebaseAuth} />
        {hasFirebaseAuth && <p className="mt-6 text-center text-sm text-[#63716d]">جديد على عقارينو؟ <a href="/signup" className="font-semibold text-[#247568] underline">إنشاء حساب عبر Google</a></p>}
        <div className="mt-8 flex items-center justify-center gap-2 text-xs text-[#63716d]"><span className="h-1.5 w-1.5 rounded-full bg-[#247568]" />اتصال آمن · بياناتك داخل منظمتك فقط</div>
        <div className="mt-3 flex items-center justify-center gap-4 text-xs text-[#63716d]"><a href="/privacy" className="underline">سياسة الخصوصية</a><a href="/terms" className="underline">شروط الاستخدام</a></div>
      </div>
    </section>
    <section className="relative hidden overflow-hidden bg-[#173f3b] lg:block">
      <img src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1600&q=85" alt="مساحة معيشة معاصرة في وحدة سكنية" className="absolute inset-0 h-full w-full object-cover opacity-45" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#102f2c] via-[#173f3b]/35 to-[#173f3b]/20" />
      <div className="absolute inset-x-0 bottom-0 p-14 text-white xl:p-20"><div className="mb-8 h-px w-16 bg-[#f1d49e]" /><h2 className="max-w-xl text-[34px] leading-[1.55]">من أول سؤال إلى مفتاح المعاينة، الفريق يرى الصورة كاملة.</h2><p className="mt-5 max-w-lg text-base leading-8 text-[#d4e4df]">ردود مصرية طبيعية، معلومات وحدات دقيقة، وقرار بشري واضح قبل كل رسالة.</p><div className="mt-10 flex gap-10 border-t border-white/20 pt-6 text-sm text-[#d4e4df]"><span>٥ قنوات في صندوق واحد</span><span>إيجار وبيع</span><span>اعتماد بشري</span></div></div>
    </section>
  </main></ServerLocalized>;
}



