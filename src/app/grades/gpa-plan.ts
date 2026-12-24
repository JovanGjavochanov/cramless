// The target-GPA plan, as pure functions: which grades to aim for in the
// unfinished courses, and which finished courses are worth a makeup exam.
//
// Grades are positions in GRADE_SCALE here (0 is an A, the last is an F), so
// "one step up" is `position - 1`.
import { GradeComponent, IsoDate } from '../core/models';
import { courseStanding, gpa, GpaMode, GRADE_SCALE, GradeStep, percentToGrade } from './grades';

const F = GRADE_SCALE.length - 1;
const LOWEST_PASS = F - 1;

/** A makeup exam has to be worth sitting: at least one whole letter up, which is three steps. */
const MAKEUP_JUMP = 3;

/** How hard a finished course was for the user, judged by the grade they got. */
export type Difficulty = 'Hard' | 'Medium' | 'Easier';

export function difficultyOf(grade: GradeStep): Difficulty {
  switch (grade.letter[0]) {
    case 'A':
    case 'B':
      return 'Easier';
    case 'C':
      return 'Medium';
    default:
      return 'Hard';
  }
}

export interface PlanCourse {
  id: string;
  credits: number;
  /** The grade it has now, or is heading for. */
  from: number;
  /** The best grade the plan may ask for. Equal to `from` when it can't change. */
  limit: number;
  /** How many steps the first raise has to be. */
  firstJump: number;
}

/** A finished course. It can only change with a makeup exam. */
export function finishedCourse(
  course: { id: string; credits: number; grade: GradeStep },
  canRetake: boolean,
): PlanCourse {
  const from = GRADE_SCALE.indexOf(course.grade);
  return {
    id: course.id,
    credits: course.credits,
    from,
    limit: canRetake ? twoLettersUp(course.grade) : from,
    firstJump: MAKEUP_JUMP,
  };
}

/** The most a makeup exam should aim for: from a D (with any sign) to a B, from a C or B to an A. */
function twoLettersUp(grade: GradeStep): number {
  const letters = 'ABCDF';
  const goal = letters[Math.max(0, letters.indexOf(grade.letter[0]) - 2)];
  return GRADE_SCALE.findIndex((step) => step.letter === goal);
}

/**
 * An unfinished course. It starts from the grade so far, or from the user's
 * usual grade before anything is graded, and never below a pass. The scores it
 * already has decide the best grade that is still possible.
 */
export function unfinishedCourse(
  course: { id: string; credits: number; parts: readonly GradeComponent[] },
  usualGpa: number | null,
): PlanCourse {
  const { earned, gradedWeight, openWeight, soFar } = courseStanding(course.parts);
  const total = gradedWeight + openWeight;
  const best = total === 0 ? 100 : ((earned + openWeight) / total) * 100;
  const limit = GRADE_SCALE.indexOf(percentToGrade(best));
  const heading =
    soFar === null ? usualGrade(usualGpa) : GRADE_SCALE.indexOf(percentToGrade(soFar));
  return {
    id: course.id,
    credits: course.credits,
    from: Math.max(limit, Math.min(heading, LOWEST_PASS)),
    limit,
    firstJump: 1,
  };
}

/** The letter closest under this GPA; a C, the middle of the scale, when there's no GPA yet. */
function usualGrade(average: number | null): number {
  return GRADE_SCALE.findIndex((step) => step.gpa <= (average ?? 2));
}

export interface GpaPlan {
  reached: boolean;
  /** The GPA with every grade in the plan. */
  gpa: number;
  /** The grade to aim for in each course, in the order the courses were given. */
  aims: { id: string; from: GradeStep; to: GradeStep }[];
}

/**
 * Raises one grade at a time, always the one that costs the least effort for
 * what it adds to the GPA, until the target is reached or nothing can go higher.
 */
export function planForTarget(
  courses: readonly PlanCourse[],
  target: number,
  mode: GpaMode = 'average',
): GpaPlan {
  const aims = courses.map((course) => course.from);
  const total = () =>
    gpa(
      courses.map(({ credits }, i) => ({ credits, gpa: GRADE_SCALE[aims[i]].gpa })),
      mode,
    ) ?? 0;
  // A tiny tolerance: 3.33 + 3.67 averaging to 3.4999… must count as 3.5.
  const reached = () => total() >= target - 1e-9;

  while (!reached()) {
    const raise = cheapestRaise(courses, aims, mode);
    if (raise === null) {
      break; // every course is at its limit
    }
    aims[raise.index] = raise.to;
  }
  if (reached()) {
    lowerWhatIsNotNeeded(courses, aims, reached);
  }

  return {
    reached: reached(),
    gpa: total(),
    aims: courses.map(({ id, from }, i) => ({
      id,
      from: GRADE_SCALE[from],
      to: GRADE_SCALE[aims[i]],
    })),
  };
}

/** Each step is harder than the one before: 1 for the first, 2 for the second, and so on, added up. */
function effort(steps: number): number {
  return (steps * (steps + 1)) / 2;
}

function cheapestRaise(
  courses: readonly PlanCourse[],
  aims: readonly number[],
  mode: GpaMode,
): { index: number; to: number } | null {
  let best: { index: number; to: number; cost: number } | null = null;
  for (const [index, course] of courses.entries()) {
    const aim = aims[index];
    const to = aim - (aim === course.from ? course.firstJump : 1);
    if (to < course.limit) {
      continue;
    }
    const credits = mode === 'average' ? 1 : course.credits;
    const gain = (GRADE_SCALE[to].gpa - GRADE_SCALE[aim].gpa) * credits;
    const cost = (effort(course.from - to) - effort(course.from - aim)) / gain;
    // At the same cost the lower grade goes first: a C is easier to get than an A.
    // GPA steps are 0.33 or 0.34, so costs this close count as the same.
    const same = best !== null && Math.abs(cost - best.cost) < 0.05 * best.cost;
    if (best === null || (same ? to > best.to : cost < best.cost)) {
      best = { index, to, cost };
    }
  }
  return best;
}

/**
 * The last raise can go past the target, which makes an earlier one unnecessary.
 * This takes back every step the target doesn't need. Changes `aims`.
 */
function lowerWhatIsNotNeeded(
  courses: readonly PlanCourse[],
  aims: number[],
  reached: () => boolean,
): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const [index, course] of courses.entries()) {
      const aim = aims[index];
      if (aim === course.from) {
        continue;
      }
      // Less than the first jump isn't worth it, so the course goes all the way back.
      aims[index] = course.from - aim > course.firstJump ? aim + 1 : course.from;
      if (reached()) {
        changed = true;
      } else {
        aims[index] = aim;
      }
    }
  }
}

export type Season = 'fall' | 'spring';

/** Fall semesters are the odd ones: 1, 3, 5 and 7. */
export function seasonOf(semester: number): Season {
  return semester % 2 === 1 ? 'fall' : 'spring';
}

/** The semester going on: fall until its makeup exams in February, then spring. */
export function currentSeason(today: IsoDate): Season {
  const month = Number(today.slice(5, 7));
  return month >= 9 || month <= 2 ? 'fall' : 'spring';
}
