// The target-GPA plan. Every grade here is made up.
import { GradeComponent } from '../core/models';
import {
  currentSeason,
  difficultyOf,
  finishedCourse,
  planForTarget,
  seasonOf,
  unfinishedCourse,
} from './gpa-plan';
import { GRADE_SCALE, GradeStep } from './grades';

function step(letter: string): GradeStep {
  const found = GRADE_SCALE.find((s) => s.letter === letter);
  if (!found) {
    throw new Error(letter);
  }
  return found;
}

const letterAt = (position: number) => GRADE_SCALE[position].letter;

/** A finished course; one with `makeup` can be raised. */
function done(id: string, letter: string, makeup = true, credits = 6) {
  return finishedCourse({ id, credits, grade: step(letter) }, makeup);
}

function part(weight: number, score: number | null): GradeComponent {
  return { id: `p${weight}-${score}`, name: 'Part', weight, score };
}

function open(id: string, parts: GradeComponent[], usual: number | null = 2) {
  return unfinishedCourse({ id, credits: 6, parts }, usual);
}

/** The plan's changes as text, like "a: D– → B". */
function changes(plan: ReturnType<typeof planForTarget>): string[] {
  return plan.aims
    .filter((aim) => aim.from !== aim.to)
    .map((aim) => `${aim.id}: ${aim.from.letter} → ${aim.to.letter}`);
}

describe('difficultyOf', () => {
  it.each([
    ['A–', 'Easier'],
    ['B–', 'Easier'],
    ['C+', 'Medium'],
    ['D–', 'Hard'],
    ['F', 'Hard'],
  ])('%s is %s', (letter, difficulty) => {
    expect(difficultyOf(step(letter))).toBe(difficulty);
  });
});

describe('finishedCourse', () => {
  it.each([
    ['F', 'C'],
    ['D–', 'B'],
    ['C+', 'A'],
    ['B', 'A'],
  ])('a makeup exam from %s aims for at most %s', (from, limit) => {
    expect(letterAt(done('a', from).limit)).toBe(limit);
  });

  it('cannot change without a makeup exam', () => {
    const course = done('a', 'D–', false);

    expect(course.limit).toBe(course.from);
  });
});

describe('unfinishedCourse', () => {
  it('starts from the grade so far, and stops at what the scores still allow', () => {
    // 70 on 40% is 28 points; with 100 on the other 60% that's 88, a B+.
    const course = open('a', [part(40, 70), part(60, null)]);

    expect(letterAt(course.from)).toBe('C–');
    expect(letterAt(course.limit)).toBe('B+');
  });

  it('starts from the usual grade before anything is graded', () => {
    expect(letterAt(open('a', [part(100, null)], 2.4).from)).toBe('C+');
    expect(letterAt(open('a', [], null).from)).toBe('C');
    expect(letterAt(open('a', []).limit)).toBe('A');
  });

  it('never plans for a fail while a pass is possible', () => {
    expect(letterAt(open('a', [part(30, 20), part(70, null)]).from)).toBe('D–');
  });

  it('accepts the fail once a pass is impossible', () => {
    // 10 points and 40 left: 50 at most.
    const course = open('a', [part(60, 100 / 6), part(40, null)]);

    expect([letterAt(course.from), letterAt(course.limit)]).toEqual(['F', 'F']);
  });
});

describe('planForTarget', () => {
  it('asks for nothing when the target is already reached', () => {
    const plan = planForTarget([done('a', 'B'), done('b', 'A')], 3.5);

    expect(plan.reached).toBe(true);
    expect(changes(plan)).toEqual([]);
  });

  it('prefers two medium raises over one big one', () => {
    // 0.67 × 2 + 4 = 5.34; an average of 2.5 needs 7.5. One D– can only go to a B (+2.33),
    // which would be enough on its own, but two smaller raises are less work.
    const plan = planForTarget([done('a', 'D–'), done('b', 'D–'), done('c', 'A')], 2.5);

    expect(plan.reached).toBe(true);
    expect(changes(plan)).toEqual(['a: D– → C', 'b: D– → C–']);
  });

  it('takes the lower grade first when the effort is the same', () => {
    const plan = planForTarget([done('a', 'B'), done('b', 'D–')], 2);

    expect(changes(plan)).toEqual(['b: D– → C–']);
  });

  it('raises unfinished courses a little before it asks for a makeup exam', () => {
    const plan = planForTarget([done('a', 'C'), open('b', [])], 2.1);

    expect(changes(plan)).toEqual(['b: C → C+']);
  });

  it('never asks for a makeup exam for less than a whole letter', () => {
    // From an A– only one step is left, so it isn't worth an exam.
    const plan = planForTarget([done('a', 'A–')], 3.8);

    expect(plan.reached).toBe(false);
    expect(changes(plan)).toEqual([]);
  });

  it('stops at every limit when the target is out of reach, and gives the best GPA', () => {
    const plan = planForTarget([done('a', 'D'), done('b', 'C', false)], 3.5);

    expect(plan.reached).toBe(false);
    expect(plan.gpa).toBeCloseTo((3 + 2) / 2, 10);
  });

  it('counts a target met exactly, despite rounding in the GPA values', () => {
    // (3.33 + 3.67) / 2 is 3.4999… in floating point.
    expect(planForTarget([done('a', 'B+', false), done('b', 'A–', false)], 3.5).reached).toBe(true);
  });

  it('prefers the course with more credits when weighting by credits', () => {
    const courses = [done('small', 'D', true, 2), done('big', 'D', true, 6)];

    expect(changes(planForTarget(courses, 1.7, 'credit-weighted'))).toEqual(['big: D → C']);
  });

  it('has no step to spare: lowering any grade in the plan misses the target', () => {
    const courses = [
      done('a', 'D–'),
      done('b', 'C–'),
      done('c', 'B–'),
      done('d', 'D+'),
      open('e', []),
    ];
    for (let target = 1.5; target <= 3.2; target += 0.1) {
      const plan = planForTarget(courses, target);
      expect(plan.reached).toBe(true);
      const values = plan.aims.map((aim) => aim.to.gpa);
      plan.aims.forEach((aim, i) => {
        const steps = GRADE_SCALE.indexOf(aim.from) - GRADE_SCALE.indexOf(aim.to);
        if (steps > 0) {
          const lower =
            steps > courses[i].firstJump ? GRADE_SCALE[GRADE_SCALE.indexOf(aim.to) + 1] : aim.from;
          const sum = values.reduce((total, value) => total + value, 0) - aim.to.gpa + lower.gpa;
          expect(sum / values.length).toBeLessThan(target);
        }
      });
    }
  });
});

describe('seasons', () => {
  it('counts odd semesters as fall', () => {
    expect([1, 2, 5, 8].map(seasonOf)).toEqual(['fall', 'spring', 'fall', 'spring']);
  });

  it.each([
    ['2026-09-01', 'fall'],
    ['2026-12-24', 'fall'],
    ['2027-02-28', 'fall'],
    ['2027-03-01', 'spring'],
    ['2027-08-31', 'spring'],
  ])('%s is in the %s semester', (today, season) => {
    expect(currentSeason(today)).toBe(season);
  });
});
