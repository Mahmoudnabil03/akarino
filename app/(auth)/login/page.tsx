/* eslint-disable @next/next/no-img-element -- remote architectural photography is decorative and lazily painted */
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { LoginForm } from "./login-form";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { BrandLogo } from "@/components/brand/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { env, hasFirebaseAuth } from "@/lib/env";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/today");
  const demoMode = env.isDemo && !hasFirebaseAuth;
  return <ServerLocalized><main className="grid min-h-dvh bg-surface lg:grid-cols-[1.05fr_.95fr]">
    <section className="flex items-center justify-center px-6 py-12 sm:px-12 lg:px-20">
      <div className="w-full max-w-[430px]">
        <div className="mb-12 flex items-center justify-between gap-3"><div className="brand-lockup"><BrandLogo /><span className="brand-sub">مكتب المبيعات العقارية</span></div><div className="flex items-center gap-1"><LanguageSwitch /><ThemeToggle /></div></div>
        <h1 className="text-[30px] leading-[1.45]">أهلًا بعودتك.</h1><p className="mt-3 text-[15px] text-muted">سجّل الدخول لمراجعة الردود، متابعة العملاء، وإدارة معاينات فريقك.</p>
        <LoginForm demoMode={demoMode} demoEmail={demoMode ? "admin@akarino.demo" : ""} demoPassword={demoMode ? env.demoPassword : ""} firebaseEnabled={hasFirebaseAuth} />
        {hasFirebaseAuth && <p className="mt-6 text-center text-sm text-muted">جديد على عقارينو؟ <a href="/signup" className="font-semibold text-accent underline">إنشاء حساب عبر Google</a></p>}
        <div className="mt-8 flex items-center justify-center gap-2 text-xs text-muted"><span className="h-1.5 w-1.5 rounded-full bg-lagoon" />اتصال آمن · بياناتك داخل منظمتك فقط</div>
        <div className="mt-3 flex items-center justify-center gap-4 text-xs text-muted"><a href="/privacy" className="underline">سياسة الخصوصية</a><a href="/terms" className="underline">شروط الاستخدام</a></div>
      </div>
    </section>
    <section className="relative hidden overflow-hidden bg-nile lg:block">
      <img src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1600&q=85" alt="مساحة معيشة معاصرة في وحدة سكنية" className="absolute inset-0 h-full w-full object-cover opacity-45" />
      <div className="absolute inset-0 bg-gradient-to-t from-nile-2 via-nile/35 to-nile/20" />
      <div className="absolute inset-x-0 bottom-0 p-14 text-on-brand xl:p-20"><div className="mb-8 h-px w-16 bg-gold" /><h2 className="max-w-xl text-[34px] leading-[1.55]">من أول سؤال إلى مفتاح المعاينة، الفريق يرى الصورة كاملة.</h2><p className="mt-5 max-w-lg text-base leading-8 text-on-brand-muted">ردود مصرية طبيعية، معلومات وحدات دقيقة، وقرار بشري واضح قبل كل رسالة.</p><div className="mt-10 flex gap-10 border-t border-on-brand/20 pt-6 text-sm text-on-brand-muted"><span>٥ قنوات في صندوق واحد</span><span>إيجار وبيع</span><span>اعتماد بشري</span></div></div>
    </section>
  </main></ServerLocalized>;
}



