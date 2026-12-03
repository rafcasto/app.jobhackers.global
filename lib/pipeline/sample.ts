import { writeBatch, doc, type Firestore } from "firebase/firestore";

// The sample search is no longer offered (it was noise next to a real search). What remains is the
// way out for accounts that loaded one earlier: Settings shows "Remove the sample search" while
// any row still carries `sample: true`, and this deletes them in one batch.
export async function deleteSampleData(db: Firestore, uid: string, ids: { applications: string[]; statusEvents: string[]; contacts: string[]; touches: string[] }) {
  const batch = writeBatch(db);
  ids.applications.forEach((id) => batch.delete(doc(db, "users", uid, "applications", id)));
  ids.statusEvents.forEach((id) => batch.delete(doc(db, "users", uid, "statusEvents", id)));
  ids.contacts.forEach((id) => batch.delete(doc(db, "users", uid, "contacts", id)));
  ids.touches.forEach((id) => batch.delete(doc(db, "users", uid, "touches", id)));
  await batch.commit();
}
