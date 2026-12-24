// The allowed ranges for numbers the user types. The file validator and the
// forms both use these, so a value a form accepts is always one that loads again.
export const LIMITS = {
  ects: { min: 1, max: 30 },
  hoursPerDay: { min: 0.5, max: 12 },
  /** The daily limit for all courses together, on the Availability page. */
  dailyLimitHours: { min: 0.5, max: 16 },
  topicHours: { min: 0.5, max: 200 },
  projectHours: { min: 0.5, max: 500 },
  /** The focus timer's own times, in whole minutes. */
  focusMinutes: { min: 1, max: 180 },
  breakMinutes: { min: 1, max: 60 },
  /** A grading part's share of the grade, in percent. */
  weight: { min: 1, max: 100 },
  /** Dates the user types. The top catches a year with a digit too many or a typo. */
  date: { min: '2020-01-01', max: '2035-12-31' },
} as const;

/** The semesters a course can be in: a bachelor's degree at UACS is four years. */
export const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
