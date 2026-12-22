// Grades and GPA at UACS, as pure functions. The scale and the GPA rules come
// from the official table and were checked against the my.uacs transcript
// (DEVLOG, 2026-11-23). The transcript shows course grades as whole numbers and
// averages with 2 decimals. The final percentage is rounded before the letter is
// given; truncating is the other mode of `Rounding`.
import { GradeComponent } from '../core/models';

export interface GradeStep {
  letter: string;
  /** The lowest whole percent for this letter. */
  min: number;
  /** The Macedonian 5–10 grade. */
  mk: number;
  gpa: number;
}

/** Best first. */
export const GRADE_SCALE: readonly GradeStep[] = [
  { letter: 'A', min: 96, mk: 10, gpa: 4 },
  { letter: 'A–', min: 90, mk: 10, gpa: 3.67 },
  { letter: 'B+', min: 87, mk: 9, gpa: 3.33 },
  { letter: 'B', min: 83, mk: 9, gpa: 3 },
  { letter: 'B–', min: 80, mk: 8, gpa: 2.67 },
  { letter: 'C+', min: 77, mk: 8, gpa: 2.33 },
  { letter: 'C', min: 73, mk: 7, gpa: 2 },
  { letter: 'C–', min: 70, mk: 7, gpa: 1.67 },
  { letter: 'D+', min: 67, mk: 6, gpa: 1.33 },
  { letter: 'D', min: 63, mk: 6, gpa: 1 },
  { letter: 'D–', min: 60, mk: 6, gpa: 0.67 },
  { letter: 'F', min: 0, mk: 5, gpa: 0 },
];

/** "an A", "an F", "a B+": the article that goes before a letter grade when it's read out. */
export function withArticle(letter: string): string {
  return /^[AF]/.test(letter) ? `an ${letter}` : `a ${letter}`;
}

/**
 * Removes the tiny errors of decimal arithmetic: 25% of 83 plus the rest can
 * come out as 57.49999999999999 instead of 57.5, which would give the letter below.
 */
function tidy(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export type Rounding = 'round' | 'truncate';

/** The whole percent the letter is given for. */
export function wholePercent(percent: number, rounding: Rounding = 'round'): number {
  return rounding === 'round' ? Math.round(percent) : Math.floor(percent);
}

export function percentToGrade(percent: number, rounding: Rounding = 'round'): GradeStep {
  const whole = wholePercent(percent, rounding);
  // The scale ends with F at 0, so something always matches for 0–100.
  return GRADE_SCALE.find((step) => whole >= step.min) ?? GRADE_SCALE[GRADE_SCALE.length - 1];
}

/** The exact percent a letter needs: 89.5 rounds up to 90 for an A–, truncating needs 90. */
export function threshold(step: GradeStep, rounding: Rounding = 'round'): number {
  return rounding === 'round' && step.min > 0 ? step.min - 0.5 : step.min;
}

/** The parts' weights added up; 100 for a complete course. */
export function totalWeight(parts: readonly { weight: number }[]): number {
  return tidy(parts.reduce((sum, part) => sum + part.weight, 0));
}

export interface CourseStanding {
  /** Weighted points earned so far, out of 100 for the whole course. */
  earned: number;
  gradedWeight: number;
  /** The weight still to be graded. */
  openWeight: number;
  /** The percent on the graded parts only, or null before anything is graded. */
  soFar: number | null;
  /** The final percent once every part is graded, else null. */
  final: number | null;
}

/**
 * Where a course stands. Weights are shares of the grade in percent, so a
 * score of 80 on a 40% part earns 32 of the 100 points.
 */
export function courseStanding(parts: readonly GradeComponent[]): CourseStanding {
  const graded = parts.filter((part) => part.score !== null);
  const earned = tidy(
    graded.reduce((sum, part) => sum + ((part.score ?? 0) * part.weight) / 100, 0),
  );
  const total = totalWeight(parts);
  const gradedWeight = totalWeight(graded);
  const openWeight = tidy(total - gradedWeight);
  return {
    earned,
    gradedWeight,
    openWeight,
    soFar: gradedWeight === 0 ? null : tidy((earned / gradedWeight) * 100),
    final: parts.length > 0 && openWeight === 0 ? tidy((earned / total) * 100) : null,
  };
}

export type Needed =
  | { kind: 'reached' } // already certain, even with 0 on the rest
  | { kind: 'impossible' } // not even 100 on the rest is enough
  | { kind: 'needs'; average: number }; // the average score needed on the open parts

/** "What do I need?": the average score on the parts not graded yet for a target letter. */
export function neededFor(
  parts: readonly GradeComponent[],
  target: GradeStep,
  rounding: Rounding = 'round',
): Needed {
  const { earned, openWeight, gradedWeight } = courseStanding(parts);
  const total = gradedWeight + openWeight;
  const goal = (threshold(target, rounding) * total) / 100; // points needed out of `total`
  if (earned >= goal) {
    return { kind: 'reached' };
  }
  if (openWeight === 0 || earned + openWeight < goal) {
    return { kind: 'impossible' };
  }
  // Rounded up to a tenth, so the shown score is always enough.
  const average = Math.ceil(tidy(((goal - earned) / openWeight) * 100 * 10)) / 10;
  return { kind: 'needs', average };
}

export type GpaMode = 'average' | 'credit-weighted';

export interface GradedCourse {
  credits: number;
  gpa: number;
}

/**
 * The GPA of these courses. 'average' is the plain average of the course GPA
 * values, which is what my.uacs shows; 'credit-weighted' is quality points
 * (credits × GPA) over credits, which the policy page describes. Null for none.
 */
export function gpa(courses: readonly GradedCourse[], mode: GpaMode = 'average'): number | null {
  if (courses.length === 0) {
    return null;
  }
  if (mode === 'average') {
    return courses.reduce((sum, c) => sum + c.gpa, 0) / courses.length;
  }
  const credits = courses.reduce((sum, c) => sum + c.credits, 0);
  return courses.reduce((sum, c) => sum + c.credits * c.gpa, 0) / credits;
}

/**
 * The target-GPA question: the lowest letter that, earned in every unfinished
 * course, brings the GPA to `target`. 'reached' if the finished courses alone
 * already do and nothing is left; null if not even an A everywhere is enough.
 */
export function lowestLetterFor(
  finished: readonly GradedCourse[],
  unfinishedCredits: readonly number[],
  target: number,
  mode: GpaMode = 'average',
): GradeStep | 'reached' | null {
  if (unfinishedCredits.length === 0) {
    return (gpa(finished, mode) ?? 0) >= target ? 'reached' : null;
  }
  // Worst letter first, so the first that works is the lowest.
  for (const step of [...GRADE_SCALE].reverse()) {
    const all = [...finished, ...unfinishedCredits.map((credits) => ({ credits, gpa: step.gpa }))];
    // A tiny tolerance: 3.33 + 3.67 averaging to 3.4999… must count as 3.5.
    if ((gpa(all, mode) ?? 0) >= target - 1e-9) {
      return step;
    }
  }
  return null;
}
