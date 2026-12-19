"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword } from "firebase/auth";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { firebaseLoginAction, loginAction } from "@/server/actions/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { LocalizedTree } from "@/components/i18n/localized-tree";

export function LoginForm({ demoMode = false, demoEmail = "", demoPassword = "", firebaseEnabled = false }: { demoMode?: boolean; demoEmail?: string; demoPassword?: string; firebaseEnabled?: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState(demoMode ? demoEmail : "");
  const [password, setPassword] = useState(demoMode ? demoPassword : "");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setLoading(true); setError("");
    try {
      if (firebaseEnabled) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("تعذر تهيئة Firebase. حدّث الصفحة وحاول مرة أخرى.");
        const credential = await signInWithEmailAndPassword(auth, email, password);
        const idToken = await credential.user.getIdToken();
        const result = await firebaseLoginAction(idToken);
        if (!result.ok) { setError(result.message); return; }
      } else {
        const result = await loginAction({ email, password });
        if (!result.ok) { setError(result.message); return; }
      }
      router.replace("/today"); router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تسجيل الدخول. تحقق من البيانات وحاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  return <LocalizedTree><form onSubmit={submit} className="mt-9 space-y-5">
    <div><label className="field-label" htmlFor="email">البريد الإلكتروني</label><div className="relative"><Mail size={17} className="absolute top-3.5 right-3 text-[#63716d]" /><input id="email" type="email" autoComplete="username" className="field pr-10 text-left" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} required /></div></div>
    <div><div className="flex items-center justify-between"><label className="field-label" htmlFor="password">كلمة المرور</label>{demoMode && <span className="mb-1.5 text-xs text-[#63716d]">الوضع التجريبي</span>}</div><div className="relative"><LockKeyhole size={17} className="absolute top-3.5 right-3 text-[#63716d]" /><input id="password" type={show ? "text" : "password"} autoComplete="current-password" className="field px-10 text-left" dir="ltr" value={password} onChange={(event) => setPassword(event.target.value)} required /><button type="button" onClick={() => setShow(!show)} className="absolute top-2.5 left-2 rounded p-1 text-[#63716d] hover:bg-[#e1ece8]" aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
    {error && <p className="rounded-md border border-[#efcece] bg-[#fbeaea] p-3 text-sm text-[#a13e3e]" role="alert">{error}</p>}
    <Button type="submit" size="lg" loading={loading} className="w-full">دخول إلى مساحة العمل</Button>
    {demoMode && <div className="rounded-md border border-[#dce3df] bg-[#f5f7f5] p-3 text-center text-xs leading-6 text-[#63716d]">بيانات العرض مملوءة لك مسبقًا.<br /><span dir="ltr" className="font-medium text-[#44534f]">{demoEmail} · {demoPassword}</span></div>}
  </form></LocalizedTree>;
}
