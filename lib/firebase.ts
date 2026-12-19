import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";

// Firebase web app configuration. These are public client-side values (they identify the
// project but are not credentials); access is governed by Firebase Auth and Security Rules.
// Environment variables may override any field for a different project or environment.
export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyDmilM18wg2PL3HnS6lMH3JSIOZt0lbxsM",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "akarino.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "akarino",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "akarino.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "406355048773",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:406355048773:web:9431758d604fafc70ca62c",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-8N8ND04K09",
};

export const firebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

// Browser-only initialization. Server components never call this; the Firebase SDK is
// bundled only into client components that import this module.
export function getFirebaseAuth(): Auth | null {
  if (!firebaseConfigured || typeof window === "undefined") return null;
  if (cachedAuth) return cachedAuth;
  cachedApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
  cachedAuth = getAuth(cachedApp);
  return cachedAuth;
}
