// VYORA — SM-2 Spaced Repetition Scheduler for DSA Revision

export interface Sm2Result {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: string;
}

/**
 * quality: 1 = Again (forgot), 3 = Hard, 4 = Good, 5 = Easy
 */
export function calculateNextReview(
  quality: 1 | 3 | 4 | 5,
  prevRepetitions: number,
  prevIntervalDays: number,
  prevEaseFactor: number
): Sm2Result {
  let repetitions = prevRepetitions;
  let intervalDays = prevIntervalDays;
  let easeFactor = prevEaseFactor || 2.5;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 3; // First review in 3 days
    } else if (repetitions === 1) {
      intervalDays = 7; // Second review in 7 days
    } else if (repetitions === 2) {
      intervalDays = 21; // Third review in 21 days
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    Number((easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2))
  );

  const next = new Date();
  next.setDate(next.getDate() + intervalDays);

  return {
    repetitions,
    intervalDays,
    easeFactor,
    nextReviewAt: next.toISOString()
  };
}
