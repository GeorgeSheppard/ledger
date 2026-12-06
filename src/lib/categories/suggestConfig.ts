/** Tunable numbers for category suggestions. See suggest.ts for how they combine. */

/** Weight of a past transaction in the target account with exactly this amount (cents, sign). */
export const WEIGHT_EXACT_AMOUNT = 1;
/** Weight when the amount is near (within NEAR_*) but not exact. */
export const WEIGHT_NEAR_AMOUNT = 0.25;
/** Weight of the same exact amount seen in another account. */
export const WEIGHT_OTHER_ACCOUNT = 0.4;

/** Near amount = within the larger of NEAR_ABS_CENTS and NEAR_REL of the amount. */
export const NEAR_ABS_CENTS = 50;
export const NEAR_REL = 0.02;

/** Recency: a transaction's weight halves every this many days before the newest one seen. */
export const RECENCY_HALF_LIFE_DAYS = 180;
/** Old transactions never count for less than this fraction (old stable bills still matter). */
export const RECENCY_FLOOR = 0.2;

/** One category must hold at least this share of the amount candidates to win without the note. */
export const DOMINANT_SHARE = 0.8;
/** Evidence = w / (w + EVIDENCE_HALF): total weight w of supporting history, saturating towards 1. */
export const EVIDENCE_HALF = 0.5;
/** Multiplier when the amount candidates split and the note could not separate them. */
export const AMBIGUOUS_PENALTY = 0.5;

/** Notes below this similarity (0..1) are treated as unrelated. */
export const NOTE_MIN_SIMILARITY = 0.4;
/** Confidence discount for suggestions made from the note alone (no amount evidence). */
export const NOTE_ONLY_DISCOUNT = 0.95;

/** Shown to the user, tagged "suggested" (import preview). */
export const SUGGEST_MIN_CONFIDENCE = 0.4;
/** Safe to fill in automatically (new-transaction form). */
export const AUTOFILL_MIN_CONFIDENCE = 0.6;
