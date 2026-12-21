"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GoogleAuthProvider, sendEmailVerification, signInWithEmailAndPassword, signInWithPopup, type User as FirebaseUser } from "firebase/auth";
import { Eye, EyeOff, KeyRound, LockKeyhole, Mail } from "lucide-react";
import { firebaseGoogleAuthAction, firebaseLoginAction, loginAction } from "@/server/actions/auth";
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
    case "auth/popup-closed-by-user": return "أُغلقت نافذة Google قبل إكمال تسجيل الدخول.";
    case "auth/account-exists-with-different-credential": return "يوجد حساب لهذا البريد بطريقة دخول مختلفة. استخدم الطريقة الأصلية أو أعد ضبطه من Firebase.";
    case "auth/network-request-failed": return "تعذر الاتصال بـ Firebase. تحقق من الشبكة وحاول مرة أخرى.";
    case "auth/invalid-email": return "البريد الإلكتروني غير صالح.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential": return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
    default: return caught instanceof Error ? caught.message : "تعذر تسجيل الدخول. تحقق من البيانات وحاول مرة أخرى.";
  }
}

export function LoginForm({ demoMode = false, demoEmail = "", demoPassword = "", firebaseEnabled = false }: { demoMode?: boolean; demoEmail?: string; demoPassword?: string; firebaseEnabled?: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState(demoMode ? demoEmail : "");
  const [password, setPassword] = useState(demoMode ? demoPassword : "");
  const [setupCode, setSetupCode] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [verificationUser, setVerificationUser] = useState<FirebaseUser | null>(null);
  const [verificationNotice, setVerificationNotice] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setLoading(true); setError(""); setVerificationUser(null); setVerificationNotice("");
    try {
      if (firebaseEnabled) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("تعذر تهيئة Firebase. حدّث الصفحة وحاول مرة أخرى.");
        const credential = await signInWithEmailAndPassword(auth, email, password);
        const idToken = await credential.user.getIdToken();
        const result = await firebaseLoginAction(idToken);
        if (!result.ok) {
          setError(result.message);
          if (result.id === "email-unverified") setVerificationUser(credential.user);
          return;
        }
      } else {
        const result = await loginAction({ email, password });
        if (!result.ok) { setError(result.message); return; }
      }
      router.replace("/today"); router.refresh();
    } catch (caught) {
      setError(friendlyAuthError(caught));
    } finally {
      setLoading(false);
    }
  }

  async function signInWithGoogle() {
    setGoogleLoading(true); setError(""); setVerificationUser(null); setVerificationNotice("");
    try {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error("تعذر تهيئة Firebase. حدّث الصفحة وحاول مرة أخرى.");
      const credential = await signInWithPopup(auth, new GoogleAuthProvider());
      const idToken = await credential.user.getIdToken(true);
      const result = await firebaseGoogleAuthAction(idToken, setupCode.trim());
      if (!result.ok) {
        setError(result.message);
        if (result.id === "email-unverified") setVerificationUser(credential.user);
        return;
      }
      router.replace("/today"); router.refresh();
    } catch (caught) {
      setError(friendlyAuthError(caught));
    } finally {
      setGoogleLoading(false);
    }
  }

  async function resendVerification() {
    if (!verificationUser) return;
    setVerificationNotice("");
    try {
      await sendEmailVerification(verificationUser);
      setVerificationNotice("أُعيد إرسال رسالة التحقق. افتح الرابط في بريدك الإلكتروني ثم سجّل الدخول مجددًا.");
    } catch (caught) {
      setError(friendlyAuthError(caught));
    }
  }

  return <LocalizedTree><form onSubmit={submit} className="mt-9 space-y-5">
    <div><label className="field-label" htmlFor="email">البريد الإلكتروني</label><div className="relative"><Mail size={17} className="absolute top-3.5 right-3 text-muted" /><input id="email" type="email" autoComplete="username" className="field pr-10 text-left" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} required /></div></div>
    <div><div className="flex items-center justify-between"><label className="field-label" htmlFor="password">كلمة المرور</label>{demoMode && <span className="mb-1.5 text-xs text-muted">الوضع التجريبي</span>}</div><div className="relative"><LockKeyhole size={17} className="absolute top-3.5 right-3 text-muted" /><input id="password" type={show ? "text" : "password"} autoComplete="current-password" className="field px-10 text-left" dir="ltr" value={password} onChange={(event) => setPassword(event.target.value)} required /><button type="button" onClick={() => setShow(!show)} className="absolute top-2.5 left-2 rounded p-1 text-muted hover:bg-pale" aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
    {error && <p className="rounded-md border border-danger-line bg-danger-pale p-3 text-sm text-danger" role="alert">{error}</p>}
    {verificationNotice && <p className="rounded-md border border-pale-line bg-pale p-3 text-sm text-accent" role="status">{verificationNotice}</p>}
    {verificationUser && <Button type="button" variant="secondary" size="lg" className="w-full" onClick={resendVerification}>إعادة إرسال رسالة التحقق</Button>}
    <Button type="submit" size="lg" loading={loading} className="w-full">دخول إلى مساحة العمل</Button>
    {firebaseEnabled && <>
      <div className="flex items-center gap-3 py-1 text-xs text-muted"><span className="h-px flex-1 bg-line" />أو<span className="h-px flex-1 bg-line" /></div>
      <Button type="button" variant="secondary" size="lg" className="w-full" loading={googleLoading} onClick={signInWithGoogle}><GoogleIcon />متابعة باستخدام Google</Button>
      <div><label className="field-label" htmlFor="setup-code">رمز إعداد مدير النظام (اختياري)</label><div className="relative"><KeyRound size={17} className="absolute top-3.5 right-3 text-muted" /><input id="setup-code" className="field pr-10 text-left" dir="ltr" autoComplete="off" value={setupCode} onChange={(event) => setSetupCode(event.target.value)} placeholder="أدخله فقط لإنشاء أول حساب مدير عبر Google" /></div><p className="mt-1 text-xs leading-5 text-muted">مطلوب مرة واحدة فقط عند تسجيل أول مدير بنظام عقارينو؛ يتجاهله بقية الفريق.</p></div>
    </>}
    {demoMode && <div className="rounded-md border border-line bg-canvas p-3 text-center text-xs leading-6 text-muted">بيانات العرض مملوءة لك مسبقًا.<br /><span dir="ltr" className="font-medium text-ink-soft">{demoEmail} · {demoPassword}</span></div>}
  </form></LocalizedTree>;
}
