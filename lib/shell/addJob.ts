"use client";

import { useEffect, useState } from "react";

// "Add a job" — one door, opened from the sidebar, the phone's middle tab or the Pipeline header. The shell owns the
// chooser; anything can open it.
const EVENT = "jh-add-job-open";
export function openAddJob() { window.dispatchEvent(new Event(EVENT)); }
export function useAddJobChooser(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(false);
  useEffect(() => { const on = () => setOpen(true); window.addEventListener(EVENT, on); return () => window.removeEventListener(EVENT, on); }, []);
  return [open, setOpen];
}
/** The Pipeline opens its "Add application" sheet when it lands with this param (Just track it). */
export const TRACK_PARAM = "add";
