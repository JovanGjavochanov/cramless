// The readiness rules, one small case each. "Today" is Thursday 10 December
// 2026 and the exam is on Monday 21st unless a test says otherwise.
import { Course, IsoDate, SessionStatus, StudySession, WorkStatus } from '../core/models';
import { Plan, UnplacedWork } from './plan-types';
import { readiness } from './readiness';

const TODAY = '2026-12-10';

function course(
  topics: { hours: number; status?: WorkStatus }[],
  exam: IsoDate | null = '2026-12-21',
): Course {
  return {
    id: 'ds',
    code: 'CSCI-3401',
    name: 'Data Security',
    ects: 6,
    hoursPerDay: 2,
    exam: exam === null ? null : { date: exam, start: '09:00' },
    topics: topics.map((t, i) => ({
      id: `t${i + 1}`,
      title: `Topic ${i + 1}`,
      estimatedHours: t.hours,
      status: t.status ?? 'not-started',
    })),
    gradeComponents: [],
    assessment: { knowledge: 3, difficulty: 3 },
  };
}

function session(
  date: IsoDate,
  status: SessionStatus,
  minutes = 60,
  courseId = 'ds',
): StudySession {
  return {
    id: `${date}-${status}-${courseId}`,
    target: { kind: 'topic', courseId, topicId: 't1' },
    date,
    start: '18:00',
    minutes,
    status,
    pinned: false,
  };
}

function plan(sessions: StudySession[], unplaced: UnplacedWork[] = []): Plan {
  return { sessions, unplaced };
}

function outOfTime(minutes: number, courseId = 'ds'): UnplacedWork {
  return { target: { kind: 'topic', courseId, topicId: 't1' }, minutes, reason: 'out-of-time' };
}

describe('readiness', () => {
  it('is green when the work fits and nothing recent was missed', () => {
    const result = readiness(
      course([{ hours: 4 }]),
      plan([session('2026-12-09', 'done'), session('2026-12-12', 'planned', 180)]),
      TODAY,
    );

    expect(result).toEqual({
      level: 'green',
      reason: '1 of 4 hours done.',
      doneHours: 1,
      totalHours: 4,
    });
  });

  it("counts confident topics as done, and is green when they're all confident", () => {
    const result = readiness(
      course([
        { hours: 3, status: 'confident' },
        { hours: 2, status: 'confident' },
      ]),
      plan([]),
      TODAY,
    );

    expect(result).toMatchObject({ level: 'green', doneHours: 5, totalHours: 5 });
    expect(result.reason).toBe('Every topic is marked confident.');
  });

  /** The course with grading parts that have these scores. */
  function graded(base: Course, ...scores: (number | null)[]): Course {
    const gradeComponents = scores.map((score, i) => ({
      id: `g${i}`,
      name: `Part ${i + 1}`,
      weight: 100 / scores.length,
      score,
    }));
    return { ...base, gradeComponents };
  }

  it('is green once every part is graded, even without topics or an exam date', () => {
    // 0 is a real score, so it counts as graded too.
    const result = readiness(graded(course([], null), 80, 0), plan([]), TODAY);

    expect(result.level).toBe('green');
    expect(result.reason).toBe('Every part is graded, so the course is finished.');
  });

  it("isn't at risk any more once every part is graded", () => {
    const result = readiness(graded(course([{ hours: 6 }]), 80), plan([], [outOfTime(120)]), TODAY);

    expect(result.level).toBe('green');
  });

  it('follows the other rules while a part has no score yet', () => {
    const result = readiness(graded(course([], null), 80, null), plan([]), TODAY);

    expect(result.level).toBe('yellow');
    expect(result.reason).toBe('No topics yet, so there is nothing to plan.');
  });

  it("is red when some of the course's work doesn't fit before the exam", () => {
    const result = readiness(
      course([{ hours: 6 }]),
      plan([session('2026-12-12', 'planned', 240)], [outOfTime(120)]),
      TODAY,
    );

    expect(result.level).toBe('red');
    expect(result.reason).toBe("2 hours of work don't fit before the exam.");
  });

  it('is red even when a recent session was also missed: not fitting matters more', () => {
    const result = readiness(
      course([{ hours: 6 }]),
      plan([session('2026-12-09', 'missed')], [outOfTime(60)]),
      TODAY,
    );

    expect(result.level).toBe('red');
  });

  it('is yellow after a missed session in the last 7 days, even if it was planned again', () => {
    const result = readiness(
      course([{ hours: 4 }]),
      plan([session('2026-12-09', 'missed'), session('2026-12-12', 'planned', 240)]),
      TODAY,
    );

    expect(result.level).toBe('yellow');
    expect(result.reason).toBe('1 session in the last 7 days was missed or not marked.');
  });

  it('is yellow for a past session that was never marked, since its progress is unknown', () => {
    const result = readiness(
      course([{ hours: 4 }]),
      plan([session('2026-12-08', 'planned'), session('2026-12-09', 'planned')]),
      TODAY,
    );

    expect(result.reason).toBe('2 sessions in the last 7 days were missed or not marked.');
  });

  it('forgets a missed session after a week', () => {
    const result = readiness(
      course([{ hours: 4 }]),
      plan([session('2026-12-02', 'missed'), session('2026-12-12', 'planned', 240)]),
      TODAY,
    );

    expect(result.level).toBe('green');
  });

  it("doesn't count today's sessions as behind: the day isn't over", () => {
    const result = readiness(course([{ hours: 1 }]), plan([session(TODAY, 'planned')]), TODAY);

    expect(result.level).toBe('green');
  });

  it("counts a session marked missed today: the user said so, the day needn't be over", () => {
    const result = readiness(
      course([{ hours: 2 }]),
      plan([session(TODAY, 'missed'), session('2026-12-11', 'planned', 120)]),
      TODAY,
    );

    expect(result.level).toBe('yellow');
    expect(result.reason).toBe('1 session in the last 7 days was missed or not marked.');
  });

  it('is yellow without an exam date, because nothing can be planned', () => {
    const result = readiness(course([{ hours: 4 }], null), plan([]), TODAY);

    expect(result).toMatchObject({
      level: 'yellow',
      reason: 'No exam date yet, so nothing is planned.',
    });
  });

  it('is yellow for a course with no topics yet', () => {
    expect(readiness(course([]), plan([]), TODAY)).toMatchObject({
      level: 'yellow',
      reason: 'No topics yet, so there is nothing to plan.',
    });
  });

  it('only looks at its own course', () => {
    const result = readiness(
      course([{ hours: 2 }]),
      plan(
        [session('2026-12-09', 'missed', 60, 'other'), session('2026-12-12', 'planned', 120)],
        [outOfTime(300, 'other')],
      ),
      TODAY,
    );

    expect(result.level).toBe('green');
  });

  it('is yellow when the course is rated hard and little known and the exam is close', () => {
    const weak = {
      ...course([{ hours: 2 }]),
      assessment: { knowledge: 1, difficulty: 5 },
    } as const;

    const result = readiness(weak, plan([]), TODAY);

    expect(result.level).toBe('yellow');
    expect(result.reason).toBe(
      'You rated it hard (5/5) and know it 1/5, with the exam in 11 days.',
    );
  });

  it('ignores a weak rating while the exam is more than 14 days away', () => {
    const weak = {
      ...course([{ hours: 2 }], '2027-01-18'),
      assessment: { knowledge: 1, difficulty: 5 },
    } as const;

    expect(readiness(weak, plan([]), TODAY).level).toBe('green');
  });

  it('ignores a rating that is only a little weak', () => {
    const fair = {
      ...course([{ hours: 2 }]),
      assessment: { knowledge: 2, difficulty: 4 },
    } as const;

    expect(readiness(fair, plan([]), TODAY).level).toBe('green');
  });
});

describe('readiness around the exam day', () => {
  const hard = { knowledge: 1, difficulty: 5 } as const;

  it('is green once the exam is over, even with work or missed sessions left', () => {
    const result = readiness(
      { ...course([{ hours: 4 }], '2026-12-09'), assessment: hard },
      plan([session('2026-12-08', 'missed')]),
      TODAY,
    );

    expect(result).toMatchObject({
      level: 'green',
      reason: "The exam is over, so there's nothing left to plan.",
    });
  });

  it('says "today" and "in 1 day" for a hard course', () => {
    const reason = (exam: IsoDate) =>
      readiness({ ...course([{ hours: 4 }], exam), assessment: hard }, plan([]), TODAY).reason;

    expect(reason(TODAY)).toContain('with the exam today.');
    expect(reason('2026-12-11')).toContain('with the exam in 1 day.');
  });
});
