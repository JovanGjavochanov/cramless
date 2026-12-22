// The UACS scale and GPA rules. Every number here is made up; no real grades.
import { GradeComponent } from '../core/models';
import {
  courseStanding,
  gpa,
  GRADE_SCALE,
  lowestLetterFor,
  neededFor,
  percentToGrade,
  threshold,
  withArticle,
} from './grades';

function step(letter: string) {
  const found = GRADE_SCALE.find((s) => s.letter === letter);
  if (!found) {
    throw new Error(letter);
  }
  return found;
}

function part(weight: number, score: number | null): GradeComponent {
  return { id: `p${weight}-${score}`, name: 'Part', weight, score };
}

describe('percentToGrade', () => {
  // Each pair: the last percent of the lower letter and the first of the higher one.
  const boundaries: [number, string, string][] = [
    [59, 'F', 'D–'],
    [62, 'D–', 'D'],
    [66, 'D', 'D+'],
    [69, 'D+', 'C–'],
    [72, 'C–', 'C'],
    [76, 'C', 'C+'],
    [79, 'C+', 'B–'],
    [82, 'B–', 'B'],
    [86, 'B', 'B+'],
    [89, 'B+', 'A–'],
    [95, 'A–', 'A'],
  ];

  for (const [below, lower, higher] of boundaries) {
    it(`gives ${lower} for ${below} and ${higher} for ${below + 1}`, () => {
      expect(percentToGrade(below).letter).toBe(lower);
      expect(percentToGrade(below + 1).letter).toBe(higher);
    });
  }

  it('covers 0 and 100, with the MK grade and GPA value', () => {
    expect(percentToGrade(0)).toEqual({ letter: 'F', min: 0, mk: 5, gpa: 0 });
    expect(percentToGrade(100)).toEqual({ letter: 'A', min: 96, mk: 10, gpa: 4 });
  });

  it('rounds by default, and can truncate instead', () => {
    expect(percentToGrade(89.5).letter).toBe('A–');
    expect(percentToGrade(89.49).letter).toBe('B+');
    expect(percentToGrade(89.9, 'truncate').letter).toBe('B+');
    expect(threshold(step('A–'))).toBe(89.5);
    expect(threshold(step('A–'), 'truncate')).toBe(90);
    expect(threshold(step('F'))).toBe(0);
  });
});

describe('withArticle', () => {
  it('says "an" before A and F, and "a" before the rest', () => {
    expect(['A', 'A–', 'B+', 'D', 'F'].map(withArticle)).toEqual([
      'an A',
      'an A–',
      'a B+',
      'a D',
      'an F',
    ]);
  });
});

describe('courseStanding', () => {
  it('weights each score by its share of the grade', () => {
    // 80 on 40% and 90 on 20%: 32 + 18 = 50 points of the graded 60.
    const standing = courseStanding([part(40, 80), part(20, 90), part(40, null)]);

    expect(standing.earned).toBe(50);
    expect(standing.gradedWeight).toBe(60);
    expect(standing.openWeight).toBe(40);
    expect(standing.soFar).toBeCloseTo(83.33, 2);
    expect(standing.final).toBeNull();
  });

  it('has a final percent once every part is graded', () => {
    expect(courseStanding([part(60, 70), part(40, 100)]).final).toBe(82);
  });

  it('knows nothing before the first score, or without parts', () => {
    expect(courseStanding([part(100, null)]).soFar).toBeNull();
    expect(courseStanding([]).final).toBeNull();
  });
});

describe('neededFor (what do I need?)', () => {
  it('gives the average needed on the parts not graded yet', () => {
    // 50 points so far; a B (82.5 with rounding) needs 32.5 of the open 40 → 81.25 → 81.3.
    const parts = [part(40, 80), part(20, 90), part(40, null)];

    expect(neededFor(parts, step('B'))).toEqual({ kind: 'needs', average: 81.3 });
  });

  it('says when the letter is already certain, even with 0 on the rest', () => {
    expect(neededFor([part(70, 100), part(30, null)], step('C–'))).toEqual({ kind: 'reached' });
  });

  it('says when not even 100 on the rest would be enough', () => {
    expect(neededFor([part(50, 40), part(50, null)], step('A'))).toEqual({ kind: 'impossible' });
  });

  it('needs the full threshold when truncating', () => {
    expect(neededFor([part(50, 80), part(50, null)], step('A–'), 'truncate')).toEqual({
      kind: 'needs',
      average: 100,
    });
  });
});

describe('gpa', () => {
  const courses = [
    { credits: 6, gpa: 4 },
    { credits: 6, gpa: 3 },
    { credits: 2, gpa: 1 },
  ];

  it('averages the course GPA values by default, as my.uacs shows it', () => {
    expect(gpa(courses)).toBeCloseTo(8 / 3, 10);
  });

  it('weights by credits in the other mode (quality points over credits)', () => {
    // (24 + 18 + 2) / 14
    expect(gpa(courses, 'credit-weighted')).toBeCloseTo(44 / 14, 10);
  });

  it('has no GPA without courses', () => {
    expect(gpa([])).toBeNull();
  });
});

describe('lowestLetterFor (target GPA)', () => {
  it('finds the lowest letter needed in every unfinished course', () => {
    // One finished A (4.0) and two open courses; a 3.5 average needs (3.5×3 − 4) / 2 = 3.25 → B+.
    expect(lowestLetterFor([{ credits: 6, gpa: 4 }], [6, 6], 3.5)).toEqual(step('B+'));
  });

  it('weights the open courses by credits in that mode', () => {
    // A finished 2-credit F barely matters when weighted by credits.
    const finished = [{ credits: 2, gpa: 0 }];

    expect(lowestLetterFor(finished, [6], 3, 'average')).toBeNull();
    expect(lowestLetterFor(finished, [6], 3, 'credit-weighted')).toEqual(step('A'));
  });

  it('says when the target is already reached with nothing left', () => {
    expect(lowestLetterFor([{ credits: 6, gpa: 3.67 }], [], 3.5)).toBe('reached');
    expect(lowestLetterFor([{ credits: 6, gpa: 3 }], [], 3.5)).toBeNull();
  });

  it('counts a target met exactly, despite rounding in the GPA values', () => {
    // (3.33 + 3.67) / 2 = 3.5 exactly on paper, 3.4999… in floating point.
    expect(lowestLetterFor([{ credits: 6, gpa: 3.33 }], [6], 3.5)).toEqual(step('A–'));
  });
});

describe('decimal errors', () => {
  const parts = (scores: number[], weights: number[]) =>
    weights.map((weight, i) => ({ id: `${i}`, name: `${i}`, weight, score: scores[i] }));

  it('rounds a final of exactly 72.5 up to a C, not down to a C–', () => {
    // Plain arithmetic gives 72.49999999999999 for these scores.
    const { final } = courseStanding(parts([68, 94, 55, 86, 56], [20, 30, 30, 10, 10]));

    expect(final).toBe(72.5);
    expect(percentToGrade(final ?? 0).letter).toBe('C');
  });

  it('gives the same letter as whole-number arithmetic, for every score of a last part', () => {
    for (let last = 0; last <= 100; last++) {
      const scores = [71, 83, 62, 90, last];
      const weights = [20, 30, 30, 10, 10];
      const hundredths = scores.reduce((sum, score, i) => sum + score * weights[i], 0);
      const { final } = courseStanding(parts(scores, weights));

      expect(percentToGrade(final ?? 0)).toEqual(percentToGrade(hundredths / 100));
    }
  });
});
