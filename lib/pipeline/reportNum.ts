import { doc, runTransaction } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import { paths } from "@/lib/firestore/db";

// career-ops' report number: `reports/{###}-{company-slug}-{date}.md`, the next sequential number, which the tracker
// keeps as the row's `#` (oferta.md, reserve-report-num.mjs). Here a counter under the member hands out the next
// number the first time a row gets a report, in one transaction, so two evaluations never share one. A re-evaluation
// keeps the row's number. Rows evaluated before numbering existed get theirs on their next evaluation.

const counter = (uid: string) => doc(db, "users", uid, "settings", "counters");

export async function ensureReportNum(uid: string, appId: string): Promise<number | null> {
  try {
    return await runTransaction(db, async (tx) => {
      const appRef = paths.application(uid, appId);
      const app = await tx.get(appRef);
      const have = app.data()?.reportNum;
      if (typeof have === "number") return have;
      const c = await tx.get(counter(uid));
      const next = (typeof c.data()?.reportNum === "number" ? (c.data()!.reportNum as number) : 0) + 1;
      tx.set(counter(uid), { reportNum: next }, { merge: true });
      tx.update(appRef, { reportNum: next });
      return next;
    });
  } catch { return null; } // a number is a label: never let it fail a save
}
