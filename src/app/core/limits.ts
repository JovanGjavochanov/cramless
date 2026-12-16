// The allowed ranges for numbers the user types. The file validator and the
// forms both use these, so a value a form accepts is always one that loads again.
export const LIMITS = {
  ects: { min: 1, max: 30 },
  hoursPerDay: { min: 0.5, max: 12 },
  /** The daily limit for all courses together, on the Availability page. */
  dailyLimitHours: { min: 0.5, max: 16 },
  topicHours: { min: 0.5, max: 200 },
  projectHours: { min: 0.5, max: 500 },
} as const;
