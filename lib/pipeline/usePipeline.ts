"use client";

import { useMemo } from "react";
import { useAuth } from "@/components/AuthProvider";
import { paths, useLiveCollection, useLiveDoc } from "@/lib/firestore/db";
import type { Application, CadenceSettings, Contact, StatusEvent, Touch } from "./types";
import { DEFAULT_CADENCE, threadsFor, todayISO } from "./cadence";

/** Everything the Pipeline pages read, live, from one hook — so Tracker, Messaging, Dashboard and Today agree. */
export function usePipeline() {
  const { user } = useAuth();
  const uid = user?.uid;
  const apps = useLiveCollection<Application>(uid, paths.applications, "createdAt");
  const events = useLiveCollection<StatusEvent>(uid, paths.statusEvents, "createdAt");
  const contacts = useLiveCollection<Contact>(uid, paths.contacts, "createdAt");
  const touches = useLiveCollection<Touch>(uid, paths.touches, "createdAt");
  const cadenceDoc = useLiveDoc<Partial<CadenceSettings>>(uid ? paths.cadence(uid) : null);
  const cadence = useMemo<CadenceSettings>(() => ({ ...DEFAULT_CADENCE, ...(cadenceDoc.data ?? {}) }), [cadenceDoc.data]);
  const today = todayISO();
  const threads = useMemo(() => threadsFor(contacts.data, touches.data, apps.data, cadence, today), [contacts.data, touches.data, apps.data, cadence, today]);
  const loading = apps.loading || events.loading || contacts.loading || touches.loading;
  return { uid, user, applications: apps.data, events: events.data, contacts: contacts.data, touches: touches.data, cadence, threads, today, loading };
}
export type Pipeline = ReturnType<typeof usePipeline>;
