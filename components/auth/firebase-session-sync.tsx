"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { firebaseLoginAction } from "@/server/actions/auth";
import { firebaseConfigured, getFirebaseAuth } from "@/lib/firebase";

const REFRESH_INTERVAL_MS = 50 * 60 * 1000;

// Keeps the server session cookie aligned with the Firebase client session.
// Restores an existing Firebase sign-in on the login page and re-news the
// short-lived ID token so the httpOnly cookie does not expire during active use.
export function FirebaseSessionSync() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!firebaseConfigured) return;
    const auth = getFirebaseAuth();
    if (!auth) return;

    const establish = async (forceRefresh: boolean) => {
      const user = auth.currentUser;
      if (!user) return;
      try {
        const idToken = await user.getIdToken(forceRefresh);
        const result = await firebaseLoginAction(idToken);
        if (result.ok && window.location.pathname === "/login") router.replace("/today");
      } catch {
        // A failed refresh is non-fatal; the next auth event or interval retries.
      }
    };

    const unsubscribe = onAuthStateChanged(auth, () => { void establish(false); });
    const interval = setInterval(() => { void establish(true); }, REFRESH_INTERVAL_MS);
    return () => { unsubscribe(); clearInterval(interval); };
  }, [router, pathname]);

  return null;
}
