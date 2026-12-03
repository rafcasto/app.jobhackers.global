"use client";

import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Say what is missing instead of letting `getAuth` throw `auth/invalid-api-key` from a module
// body — which rendered as a blank page. The global error boundary shows this message.
const missing = (["apiKey", "authDomain", "projectId", "appId"] as const).filter((k) => !firebaseConfig[k]);
if (missing.length) {
  throw new Error(`Firebase isn't configured: missing NEXT_PUBLIC_FIREBASE_${missing.map((k) => k.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()).join(", NEXT_PUBLIC_FIREBASE_")}. Copy .env.example to .env.local and fill it in, or set them in Vercel → Settings → Environment Variables.`);
}

export const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);

// GA4 analytics — only in the browser, only if supported, never fatal.
export async function initAnalytics() {
  if (typeof window === "undefined" || !firebaseConfig.measurementId) return null;
  try {
    const { isSupported, getAnalytics } = await import("firebase/analytics");
    if (await isSupported()) return getAnalytics(app);
  } catch { /* analytics is optional */ }
  return null;
}
