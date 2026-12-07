"use client";

import { useMemo } from "react";
import { useAuth } from "@/components/AuthProvider";
import { paths, useLiveCollection, useLiveDoc } from "@/lib/firestore/db";
import type { Application, CadenceSettings, Contact, StatusEvent, Touch } from "./types";
import { DEFAULT_CADENCE, threadsFor, todayISO } from "./cadence";
import { followupEntries, splitRetired } from "./followups";

/** Everything the Pipeline pages read, live, from one hook — so Pipeline, Follow-ups, Analytics and Today agree. */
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
  // career-ops' follow-up cadence, one entry per application (followup-cadence.mjs).
  const split = useMemo(() => splitRetired(followupEntries(apps.data, touches.data, contacts.data, events.data, cadence, today)), [apps.data, touches.data, contacts.data, events.data, cadence, today]);
  const followups = split.active;
  const retiredFollowups = split.retired;
  const followupsEnabled = cadence.enabled !== false;
  const loading = apps.loading || events.loading || contacts.loading || touches.loading;
  return { uid, user, applications: apps.data, events: events.data, contacts: contacts.data, touches: touches.data, cadence, threads, followups, retiredFollowups, followupsEnabled, today, loading };
}
export type Pipeline = ReturnType<typeof usePipeline>;
