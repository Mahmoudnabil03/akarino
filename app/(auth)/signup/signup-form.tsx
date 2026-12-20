"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { CheckCircle2, Clock3 } from "lucide-react";
import { firebaseGoogleSignUpAction } from "@/server/actions/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { LocalizedTree } from "@/components/i18n/localized-tree";

function GoogleIcon() {
  return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4C12.955 4 4 12.955 4 24s8.955 20 20 20s20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" /><path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4C16.318 4 9.656 8.337 6.306 14.691z" /><path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" /><path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" /></svg>;
}

function friendlyAuthError(caught: unknown): string {
  const code = caught && typeof caught === "object" && "code" in caught ? String((caught as { code?: string }).code) : "";
  switch (code) {
    case "auth/unauthorized-domain": return "هذا النطاق غير مصرّح به في Firebase. أضف نطاق التطبيق في Authorized domains داخل Firebase console ثم أعد المحاولة.";
    case "auth/operation-not-allowed": return "تسجيل الدخول عبر Google غير مفعّل في Firebase. فعّل مزوّد Google من Sign-in method ثم أعد المحاولة.";
    case "auth/popup-blocked": return "منع المتصفح النافذة المنبثقة. اسمح بالنوافذ المنبثقة لهذه الصفحة وحاول مرة أخرى.";
    case "auth/popup-closed-by-user": return "أُغلقت نافذة Google قبل إكمال التسجيل.";
    case "auth/account-exists-with-different-credential": return "يوجد حساب لهذا البريد بطريقة دخول مختلفة. استخدم الطريقة الأصلية أو أعد ضبطه من Firebase.";
    case "auth/network-request-failed": return "تعذر الاتصال بـ Firebase. تحقق من الشبكة وحاول مرة أخرى.";
    default: return caught instanceof Error ? caught.message : "تعذر إرسال طلب الانضمام. تحقق من البيانات وحاول مرة أخرى.";
  }
}

export function SignupForm({ firebaseEnabled = false }: { firebaseEnabled?: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function signUpWithGoogle() {
    setLoading(true); setError(""); setNotice("");
    try {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error("تعذر تهيئة Firebase. حدّث الصفحة وحاول مرة أخرى.");
      const credential = await signInWithPopup(auth, new GoogleAuthProvider());
      const idToken = await credential.user.getIdToken(true);
      const result = await firebaseGoogleSignUpAction(idToken);
      if (!result.ok) { setError(result.message); return; }
      if (result.id === "active") {
        router.replace("/today"); router.refresh();
        return;
      }
      setNotice(result.message);
    } catch (caught) {
      setError(friendlyAuthError(caught));
    } finally {
      setLoading(false);
    }
  }

  if (!firebaseEnabled) {
    return <LocalizedTree><div className="mt-9 rounded-md border border-[#dce3df] bg-[#f5f7f5] p-4 text-sm leading-7 text-[#63716d]">التسجيل الذاتي عبر Google غير مفعّل في هذه البيئة. تواصل مع مدير النظام لإضافتك إلى الفريق.</div></LocalizedTree>;
  }

  if (notice) {
    return <LocalizedTree><div className="mt-9 space-y-4">
      <div className="flex items-start gap-3 rounded-md border border-[#c7ded6] bg-[#eef5f1] p-4 text-sm leading-7 text-[#246054]" role="status">
        <CheckCircle2 size={20} className="mt-1 shrink-0" />
        <div><p className="font-semibold">تم إرسال طلب الانضمام</p><p className="mt-1">{notice}</p></div>
      </div>
      <div className="flex items-start gap-3 rounded-md border border-[#e7d3a8] bg-[#fbf4e4] p-4 text-xs leading-6 text-[#7a5a1c]">
        <Clock3 size={18} className="mt-0.5 shrink-0" />
        <p>بعد موافقة مدير النظام، سجّل الدخول من صفحة الدخول بالبريد نفسه عبر Google.</p>
      </div>
      <Link href="/login" className="btn btn-secondary btn-lg w-full">العودة إلى تسجيل الدخول</Link>
    </div></LocalizedTree>;
  }

  return <LocalizedTree><div className="mt-9 space-y-5">
    <p className="text-sm leading-7 text-[#63716d]">سجّل بالبريد المؤسسي عبر Google. سيصل طلبك إلى مدير النظام الذي يوافق عليه ثم تدخل مساحة العمل مباشرة.</p>
    {error && <p className="rounded-md border border-[#efcece] bg-[#fbeaea] p-3 text-sm text-[#a13e3e]" role="alert">{error}</p>}
    <Button type="button" size="lg" className="w-full" loading={loading} onClick={signUpWithGoogle}><GoogleIcon />إنشاء حساب باستخدام Google</Button>
    <p className="text-center text-xs leading-6 text-[#63716d]">هل لديك حساب مفعّل بالفعل؟ <Link href="/login" className="font-semibold text-[#247568] underline">تسجيل الدخول</Link></p>
  </div></LocalizedTree>;
}
