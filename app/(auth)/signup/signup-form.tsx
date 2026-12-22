"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GoogleAuthProvider, createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { CheckCircle2, Clock3, Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import { firebaseEmailSignUpAction, firebaseGoogleSignUpAction } from "@/server/actions/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import type { ActionResult } from "@/server/actions/result";
import { Button } from "@/components/ui/button";
import { LocalizedTree } from "@/components/i18n/localized-tree";

function GoogleIcon() {
  return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4C12.955 4 4 12.955 4 24s8.955 20 20 20s20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" /><path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4C16.318 4 9.656 8.337 6.306 14.691z" /><path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" /><path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" /></svg>;
}

function authErrorCode(caught: unknown): string {
  return caught && typeof caught === "object" && "code" in caught ? String((caught as { code?: string }).code) : "";
}

function friendlyAuthError(caught: unknown): string {
  const code = authErrorCode(caught);
  switch (code) {
    case "auth/unauthorized-domain": return "هذا النطاق غير مصرّح به في Firebase. أضف نطاق التطبيق في Authorized domains داخل Firebase console ثم أعد المحاولة.";
    case "auth/operation-not-allowed": return "تسجيل الدخول عبر Google أو البريد الإلكتروني غير مفعّل في Firebase. فعّل المزوّد من Sign-in method ثم أعد المحاولة.";
    case "auth/popup-blocked": return "منع المتصفح النافذة المنبثقة. اسمح بالنوافذ المنبثقة لهذه الصفحة وحاول مرة أخرى.";
    case "auth/popup-closed-by-user": return "أُغلقت نافذة Google قبل إكمال التسجيل.";
    case "auth/account-exists-with-different-credential": return "يوجد حساب لهذا البريد بطريقة دخول مختلفة. استخدم الطريقة الأصلية أو أعد ضبطه من Firebase.";
    case "auth/network-request-failed": return "تعذر الاتصال بـ Firebase. تحقق من الشبكة وحاول مرة أخرى.";
    case "auth/invalid-email": return "البريد الإلكتروني غير صالح.";
    case "auth/weak-password": return "كلمة المرور ضعيفة جدًا. استخدم ٦ أحرف على الأقل.";
    case "auth/email-already-in-use": return "هذا البريد مسجل بالفعل. سجّل الدخول بكلمة المرور الصحيحة أو استخدم بريدًا آخر.";
    case "auth/missing-password": return "اكتب كلمة المرور.";
    case "auth/wrong-password":
    case "auth/invalid-credential": return "هذا البريد مسجل بالفعل. سجّل الدخول بكلمة المرور الصحيحة أو استخدم بريدًا آخر.";
    default: return caught instanceof Error ? caught.message : "تعذر إرسال طلب الانضمام. تحقق من البيانات وحاول مرة أخرى.";
  }
}

export function SignupForm({ firebaseEnabled = false }: { firebaseEnabled?: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [verificationNotice, setVerificationNotice] = useState(false);

  function finish(result: ActionResult) {
    if (!result.ok) { setError(result.message); return; }
    if (result.id === "active") {
      router.replace("/today"); router.refresh();
      return;
    }
    setNotice(result.message);
  }

  async function signUpWithGoogle() {
    setLoading(true); setError(""); setNotice(""); setVerificationNotice(false);
    try {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error("تعذر تهيئة Firebase. حدّث الصفحة وحاول مرة أخرى.");
      const credential = await signInWithPopup(auth, new GoogleAuthProvider());
      if (!credential.user.emailVerified) {
        await sendEmailVerification(credential.user);
        setEmail(credential.user.email ?? "");
        setVerificationNotice(true);
        return;
      }
      const idToken = await credential.user.getIdToken(true);
      finish(await firebaseGoogleSignUpAction(idToken));
    } catch (caught) {
      setError(friendlyAuthError(caught));
    } finally {
      setLoading(false);
    }
  }

  async function signUpWithEmail(event: React.FormEvent) {
    event.preventDefault();
    setError(""); setNotice(""); setVerificationNotice(false);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2) { setError("اكتب اسمك الكامل (حرفان على الأقل)."); return; }
    if (password.length < 6) { setError("كلمة المرور يجب أن تكون ٦ أحرف على الأقل."); return; }
    if (password !== confirm) { setError("كلمتا المرور غير متطابقتين."); return; }
    setEmailLoading(true);
    try {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error("تعذر تهيئة Firebase. حدّث الصفحة وحاول مرة أخرى.");
      let credential;
      let createdAccount = false;
      try {
        credential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        createdAccount = true;
      } catch (caught) {
        // If the Firebase account already exists (for example from an earlier attempt), try to
        // sign in with the same credentials and route through the same join-request/resolve flow.
        if (authErrorCode(caught) !== "auth/email-already-in-use") throw caught;
        try {
          credential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        } catch {
          throw new Error("هذا البريد مسجل بالفعل. سجّل الدخول بكلمة المرور الصحيحة أو استخدم بريدًا آخر.");
        }
      }
      if (createdAccount || !credential.user.emailVerified) {
        await sendEmailVerification(credential.user);
        setVerificationNotice(true);
        return;
      }
      const idToken = await credential.user.getIdToken(true);
      finish(await firebaseEmailSignUpAction(idToken, trimmedName));
    } catch (caught) {
      setError(caught instanceof Error && !authErrorCode(caught) ? caught.message : friendlyAuthError(caught));
    } finally {
      setEmailLoading(false);
    }
  }

  if (!firebaseEnabled) {
    return <LocalizedTree><div className="mt-9 rounded-md border border-line bg-canvas p-4 text-sm leading-7 text-muted">التسجيل الذاتي غير مفعّل في هذه البيئة. تواصل مع مدير النظام لإضافتك إلى الفريق.</div></LocalizedTree>;
  }

  if (notice) {
    return <LocalizedTree><div className="mt-9 space-y-4">
      <div className="flex items-start gap-3 rounded-md border border-pale-line bg-pale p-4 text-sm leading-7 text-accent" role="status">
        <CheckCircle2 size={20} className="mt-1 shrink-0" />
        <div><p className="font-semibold">تم إرسال طلب الانضمام</p><p className="mt-1">{notice}</p></div>
      </div>
      <div className="flex items-start gap-3 rounded-md border border-amber-line bg-amber-pale p-4 text-xs leading-6 text-amber-ink">
        <Clock3 size={18} className="mt-0.5 shrink-0" />
        <p>بعد موافقة مدير النظام، سجّل الدخول من صفحة الدخول بالبريد نفسه.</p>
      </div>
      <Link href="/login" className="btn btn-secondary btn-lg w-full">العودة إلى تسجيل الدخول</Link>
    </div></LocalizedTree>;
  }

  return <LocalizedTree><div className="mt-9 space-y-5">
    <p className="text-sm leading-7 text-muted">أنشئ حسابك عبر Google أو بالبريد الإلكتروني وكلمة المرور. سيصل طلبك إلى مدير النظام الذي يوافق عليه ثم تدخل مساحة العمل مباشرة.</p>
    {error && <p className="rounded-md border border-danger-line bg-danger-pale p-3 text-sm text-danger" role="alert">{error}</p>}
    {verificationNotice && <div className="flex items-start gap-3 rounded-md border border-pale-line bg-pale p-4 text-sm leading-7 text-accent" role="status">
      <CheckCircle2 size={20} className="mt-1 shrink-0" />
      <div><p className="font-semibold">تحقق من بريدك الإلكتروني</p><p className="mt-1">أرسلنا رسالة تحقق إلى <span dir="ltr">{email.trim()}</span>. أكمل التحقق ثم أعد المحاولة.</p></div>
    </div>}
    <Button type="button" size="lg" className="w-full" loading={loading} onClick={signUpWithGoogle}><GoogleIcon />إنشاء حساب باستخدام Google</Button>
    <div className="flex items-center gap-3 py-1 text-xs text-muted"><span className="h-px flex-1 bg-line" />أو<span className="h-px flex-1 bg-line" /></div>
    <form onSubmit={signUpWithEmail} className="space-y-4" noValidate>
      <div><label className="field-label" htmlFor="signup-name">الاسم الكامل</label><div className="relative"><UserRound size={17} className="absolute top-3.5 right-3 text-muted" /><input id="signup-name" type="text" autoComplete="name" className="field pr-10" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} /></div></div>
      <div><label className="field-label" htmlFor="signup-email">البريد الإلكتروني</label><div className="relative"><Mail size={17} className="absolute top-3.5 right-3 text-muted" /><input id="signup-email" type="email" autoComplete="email" className="field pr-10 text-left" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} required /></div></div>
      <div><label className="field-label" htmlFor="signup-password">كلمة المرور</label><div className="relative"><LockKeyhole size={17} className="absolute top-3.5 right-3 text-muted" /><input id="signup-password" type={show ? "text" : "password"} autoComplete="new-password" className="field px-10 text-left" dir="ltr" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={6} /><button type="button" onClick={() => setShow(!show)} className="absolute top-2.5 left-2 rounded p-1 text-muted hover:bg-pale" aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div><span className="field-hint">٦ أحرف على الأقل</span></div>
      <div><label className="field-label" htmlFor="signup-confirm">تأكيد كلمة المرور</label><div className="relative"><LockKeyhole size={17} className="absolute top-3.5 right-3 text-muted" /><input id="signup-confirm" type={show ? "text" : "password"} autoComplete="new-password" className="field pr-10 text-left" dir="ltr" value={confirm} onChange={(event) => setConfirm(event.target.value)} required minLength={6} /></div></div>
      <Button type="submit" size="lg" className="w-full" loading={emailLoading}>إنشاء حساب بالبريد الإلكتروني</Button>
    </form>
    <p className="text-center text-xs leading-6 text-muted">هل لديك حساب مفعّل بالفعل؟ <Link href="/login" className="font-semibold text-accent underline">تسجيل الدخول</Link></p>
  </div></LocalizedTree>;
}
