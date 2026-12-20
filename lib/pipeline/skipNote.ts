import { APPLY_MIN } from "./stages";

/** The application page's "Mark as Skip" note: the score against the apply line. */
export const skipNote = (score: number | null | undefined) => `Scored ${typeof score === "number" ? score.toFixed(1) : "—"} — under the ${APPLY_MIN.toFixed(1)} apply line`;

/** Skip from a flow page: under the apply line it reads as "Mark as Skip" does; at or above it, says where it came from. */
const skipNoteFrom = (place: string) => (score: number | null | undefined) => (typeof score === "number" && score >= APPLY_MIN ? `Skipped from ${place} — scored ${score.toFixed(1)}` : skipNote(score));
export const evaluateSkipNote = skipNoteFrom("Evaluate");
export const kitSkipNote = skipNoteFrom("the Application kit");
