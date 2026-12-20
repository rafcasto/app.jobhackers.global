import { APPLY_MIN } from "./stages";

/** The application page's "Mark as Skip" note: the score against the apply line. */
export const skipNote = (score: number | null | undefined) => `Scored ${typeof score === "number" ? score.toFixed(1) : "—"} — under the ${APPLY_MIN.toFixed(1)} apply line`;

/** Skip from the Evaluate page: under the apply line it reads as "Mark as Skip" does; at or above it, says where it came from. */
export const evaluateSkipNote = (score: number | null | undefined) => (typeof score === "number" && score >= APPLY_MIN ? `Skipped from Evaluate — scored ${score.toFixed(1)}` : skipNote(score));
