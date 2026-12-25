// The planner's rules, one small case each. The week used is
// Monday 7 – Sunday 13 December 2026, and "today" is Monday 7th.
import {
  Availability,
  AvailabilityBlock,
  BusyDay,
  CalendarPeriod,
  Course,
  IsoDate,
  Project,
  StudySession,
  WorkStatus,
} from '../core/models';
import { buildPlan } from './plan';
import { Plan, PlanInput } from './plan-types';

const MONDAY = '2026-12-07';

function course(
  id: string,
  exam: IsoDate | null,
  topicHours: number[],
  options: {
    hoursPerDay?: number;
    status?: WorkStatus;
    assessment?: Course['assessment'];
  } = {},
): Course {
  return {
    id,
    code: id.toUpperCase(),
    name: `Course ${id}`,
    ects: 6,
    hoursPerDay: options.hoursPerDay ?? 4,
    exam: exam === null ? null : { date: exam, start: '09:00' },
    topics: topicHours.map((estimatedHours, index) => ({
      id: `${id}-t${index + 1}`,
      title: `Topic ${index + 1}`,
      estimatedHours,
      status: options.status ?? 'not-started',
    })),
    gradeComponents: [],
    assessment: options.assessment ?? { knowledge: 3, difficulty: 3 },
  };
}

function block(weekday: AvailabilityBlock['weekday'], start: string, end: string) {
  return { id: `${weekday}-${start}`, weekday, start, end };
}

function input(
  courses: Course[],
  blocks: AvailabilityBlock[],
  extra: {
    busyDays?: BusyDay[];
    projects?: Project[];
    calendar?: CalendarPeriod[];
    dailyLimitHours?: number;
  } = {},
): PlanInput {
  const availability: Availability = {
    blocks,
    busyDays: extra.busyDays ?? [],
    calendar: extra.calendar ?? [],
  };
  if (extra.dailyLimitHours !== undefined) {
    availability.dailyLimitHours = extra.dailyLimitHours;
  }
  return { courses, projects: extra.projects ?? [], availability };
}

/** "2026-12-08 16:00 60 a-t1": one line per session, easy to read in a failing test. */
function lines(plan: ReturnType<typeof buildPlan>): string[] {
  return plan.sessions.map((s) => {
    const what =
      s.target.kind === 'topic'
        ? s.target.topicId
        : s.target.kind === 'project'
          ? s.target.projectId
          : 'review';
    return `${s.date} ${s.start} ${s.minutes} ${what}`;
  });
}

describe('buildPlan (v1: greedy, earliest deadline first, paced)', () => {
  it('splits a topic into 60-minute sessions inside a free block', () => {
    const plan = buildPlan(
      input([course('a', '2026-12-10', [2])], [block('tue', '16:00', '19:00')]),
      MONDAY,
    );

    expect(lines(plan)).toEqual(['2026-12-08 16:00 60 a-t1', '2026-12-08 17:00 60 a-t1']);
    expect(plan.unplaced).toEqual([]);
  });

  it('uses a 30-minute session when only 30–59 minutes of a block are left', () => {
    const plan = buildPlan(
      input([course('a', '2026-12-20', [1])], [block('tue', '16:00', '16:45')]),
      MONDAY,
    );

    expect(lines(plan)).toEqual(['2026-12-08 16:00 30 a-t1', '2026-12-15 16:00 30 a-t1']);
  });

  it('leaves a block shorter than 30 minutes empty', () => {
    const plan = buildPlan(
      input([course('a', '2026-12-20', [1])], [block('tue', '16:00', '16:20')]),
      MONDAY,
    );

    expect(plan.sessions).toEqual([]);
    expect(plan.unplaced).toEqual([
      {
        target: { kind: 'topic', courseId: 'a', topicId: 'a-t1' },
        minutes: 60,
        reason: 'out-of-time',
      },
    ]);
  });

  it('plans nothing on or after the exam day, and reports what is left', () => {
    const plan = buildPlan(
      input(
        [course('a', '2026-12-08', [4])],
        [block('mon', '10:00', '12:00'), block('tue', '10:00', '12:00')],
      ),
      MONDAY,
    );

    expect(lines(plan)).toEqual(['2026-12-07 10:00 60 a-t1', '2026-12-07 11:00 60 a-t1']);
    expect(plan.unplaced).toMatchObject([{ minutes: 120, reason: 'out-of-time' }]);
  });

  // v1 failure #1 (DEVLOG 2026-12-06): it did all four hours on the first
  // Tuesday and nothing in the two weeks before the exam.
  it("spreads a course's work evenly over the days before its exam", () => {
    const plan = buildPlan(
      input(
        [course('a', '2026-12-21', [2, 2])],
        [block('tue', '16:00', '20:00'), block('thu', '16:00', '20:00')],
      ),
      MONDAY,
    );

    expect(lines(plan)).toEqual([
      '2026-12-08 16:00 60 a-t1',
      '2026-12-10 16:00 60 a-t1',
      '2026-12-15 16:00 60 a-t2',
      '2026-12-17 16:00 60 a-t2',
    ]);
  });

  it('works on the earliest exam first', () => {
    const plan = buildPlan(
      input(
        [course('late', '2026-12-20', [1]), course('soon', '2026-12-10', [1])],
        [block('tue', '10:00', '11:00')],
      ),
      MONDAY,
    );

    expect(lines(plan)).toEqual(['2026-12-08 10:00 60 soon-t1', '2026-12-15 10:00 60 late-t1']);
  });

  it("keeps to each course's hours a day and fills the rest with the next course", () => {
    const plan = buildPlan(
      input(
        // One Saturday before the exams, so only "hours a day" limits them, not the pace.
        [
          course('a', '2026-12-14', [3], { hoursPerDay: 1 }),
          course('b', '2026-12-14', [2], { hoursPerDay: 2 }),
        ],
        [block('sat', '10:00', '14:00')],
      ),
      MONDAY,
    );

    expect(lines(plan)).toEqual([
      '2026-12-12 10:00 60 a-t1',
      '2026-12-12 11:00 60 b-t1',
      '2026-12-12 12:00 60 b-t1',
    ]);
    expect(plan.unplaced).toMatchObject([{ minutes: 120, reason: 'out-of-time' }]);
  });

  it('skips busy days', () => {
    const plan = buildPlan(
      input([course('a', '2026-12-20', [1])], [block('tue', '16:00', '17:00')], {
        busyDays: [{ date: '2026-12-08', reason: 'Trip' }],
      }),
      MONDAY,
    );

    expect(lines(plan)).toEqual(['2026-12-15 16:00 60 a-t1']);
  });

  it('skips topics the user is already confident in', () => {
    const plan = buildPlan(
      input(
        [course('a', '2026-12-20', [3], { status: 'confident' })],
        [block('tue', '16:00', '19:00')],
      ),
      MONDAY,
    );

    expect(plan.sessions).toEqual([]);
    expect(plan.unplaced).toEqual([]);
  });

  it('reports the topics of a course without an exam date instead of guessing one', () => {
    const plan = buildPlan(
      input([course('a', null, [2])], [block('tue', '16:00', '19:00')]),
      MONDAY,
    );

    expect(plan.sessions).toEqual([]);
    expect(plan.unplaced).toEqual([
      {
        target: { kind: 'topic', courseId: 'a', topicId: 'a-t1' },
        minutes: 120,
        reason: 'no-exam-date',
      },
    ]);
  });

  it("plans a project before its deadline, sharing its course's hours a day", () => {
    const project: Project = {
      id: 'p1',
      courseId: 'a',
      title: 'Report',
      deadline: '2026-12-10',
      estimatedHours: 6,
      status: 'learning',
    };
    const plan = buildPlan(
      input(
        [course('a', null, [], { hoursPerDay: 2 })],
        [
          block('mon', '18:00', '22:00'),
          block('tue', '18:00', '22:00'),
          block('wed', '18:00', '22:00'),
        ],
        { projects: [project] },
      ),
      MONDAY,
    );

    expect(lines(plan)).toEqual([
      '2026-12-07 18:00 60 p1',
      '2026-12-07 19:00 60 p1',
      '2026-12-08 18:00 60 p1',
      '2026-12-08 19:00 60 p1',
      '2026-12-09 18:00 60 p1',
      '2026-12-09 19:00 60 p1',
    ]);
    expect(plan.sessions[0].target).toEqual({ kind: 'project', projectId: 'p1' });
  });

  it('gives sessions unique ids, the planned status, and no pins', () => {
    const plan = buildPlan(
      input([course('a', '2026-12-20', [3])], [block('tue', '16:00', '19:00')]),
      MONDAY,
    );

    expect(new Set(plan.sessions.map((s) => s.id)).size).toBe(plan.sessions.length);
    expect(plan.sessions.every((s) => s.status === 'planned' && !s.pinned)).toBe(true);
  });

  it('gives the same plan for the same input, and does not change the input', () => {
    const data = input([course('a', '2026-12-20', [3])], [block('tue', '16:00', '19:00')]);
    const copy = structuredClone(data);

    expect(buildPlan(data, MONDAY)).toEqual(buildPlan(data, MONDAY));
    expect(data).toEqual(copy);
  });

  it('plans nothing when there is no free time, and reports all the work', () => {
    const plan = buildPlan(input([course('a', '2026-12-20', [2, 1])], []), MONDAY);

    expect(plan.sessions).toEqual([]);
    expect(plan.unplaced.map((u) => u.minutes)).toEqual([120, 60]);
  });
});

describe('buildPlan with sessions already in the plan (re-planning)', () => {
  const WEDNESDAY = '2026-12-09';

  /** 4 hours for an exam on Monday 21st, free on Tuesday and Thursday evenings. */
  function twoWeeks(options: { hoursPerDay?: number } = {}): PlanInput {
    return input(
      [course('a', '2026-12-21', [2, 2], options)],
      [block('tue', '16:00', '20:00'), block('thu', '16:00', '20:00')],
    );
  }

  /** The same plan with one session's status changed, as the store does when it's marked. */
  function mark(plan: Plan, date: IsoDate, status: StudySession['status']): StudySession[] {
    return plan.sessions.map((s) => (s.date === date ? { ...s, status } : s));
  }

  /** Like lines(), with the status, so kept and new sessions can be told apart. */
  function withStatus(plan: Plan): string[] {
    return lines(plan).map((line, i) => `${line} ${plan.sessions[i].status}`);
  }

  it('changes nothing when nothing was marked', () => {
    const data = twoWeeks();
    const first = buildPlan(data, MONDAY);

    expect(buildPlan(data, MONDAY, first.sessions)).toEqual(first);
  });

  it('keeps a done session and adds nothing for it', () => {
    const data = twoWeeks();
    const first = buildPlan(data, MONDAY);

    const again = buildPlan(data, WEDNESDAY, mark(first, '2026-12-08', 'done'));

    expect(withStatus(again)).toEqual([
      '2026-12-08 16:00 60 a-t1 done',
      '2026-12-10 16:00 60 a-t1 planned',
      '2026-12-15 16:00 60 a-t2 planned',
      '2026-12-17 16:00 60 a-t2 planned',
    ]);
  });

  // The rule from DAILY-PLAN.md: missing one session must not move other days.
  it('plans a missed session again in free time, without moving any other session', () => {
    const data = twoWeeks();
    const first = buildPlan(data, MONDAY);

    const again = buildPlan(data, WEDNESDAY, mark(first, '2026-12-08', 'missed'));

    // Every session from before is still there, unchanged (apart from the one marked).
    for (const before of first.sessions) {
      const after = again.sessions.find((s) => s.id === before.id);
      expect(after).toEqual(
        before.date === '2026-12-08' ? { ...before, status: 'missed' } : before,
      );
    }
    // The missed hour is paced over the 3 study days left, in the gaps after the kept sessions.
    expect(withStatus(again)).toEqual([
      '2026-12-08 16:00 60 a-t1 missed',
      '2026-12-10 16:00 60 a-t1 planned',
      '2026-12-10 17:00 30 a-t1 planned',
      '2026-12-15 16:00 60 a-t2 planned',
      '2026-12-15 17:00 30 a-t1 planned',
      '2026-12-17 16:00 60 a-t2 planned',
    ]);
    expect(again.unplaced).toEqual([]);
  });

  it("counts the sessions already planned towards a course's hours a day", () => {
    // 1 hour a day: Tuesday 15th already has its hour, so the missed one has nowhere to go.
    const data = input(
      [course('a', '2026-12-21', [2], { hoursPerDay: 1 })],
      [block('tue', '16:00', '20:00')],
    );
    const first = buildPlan(data, MONDAY);

    const again = buildPlan(data, WEDNESDAY, mark(first, '2026-12-08', 'missed'));

    expect(lines(again)).toEqual(['2026-12-08 16:00 60 a-t1', '2026-12-15 16:00 60 a-t1']);
    expect(again.unplaced).toMatchObject([{ minutes: 60, reason: 'out-of-time' }]);
  });

  it('never puts new work on top of a missed session', () => {
    // The only free hour before the exam is the one that was missed.
    const data = input([course('a', '2026-12-09', [1])], [block('tue', '16:00', '17:00')]);
    const first = buildPlan(data, MONDAY);

    const again = buildPlan(data, '2026-12-08', mark(first, '2026-12-08', 'missed'));

    expect(withStatus(again)).toEqual(['2026-12-08 16:00 60 a-t1 missed']);
    expect(again.unplaced).toMatchObject([{ minutes: 60, reason: 'out-of-time' }]);
  });

  it('drops planned sessions for work that is gone, but keeps what was done', () => {
    const data = twoWeeks();
    const first = buildPlan(data, MONDAY);
    const sessions = mark(first, '2026-12-08', 'done');
    // Now topic 1 is confident and topic 2 was deleted.
    const changed = input(
      [course('a', '2026-12-21', [2], { status: 'confident' })],
      data.availability.blocks,
    );

    const again = buildPlan(changed, WEDNESDAY, sessions);

    expect(withStatus(again)).toEqual(['2026-12-08 16:00 60 a-t1 done']);
  });
});

// Planner v2, part 1 (Dec 16): v1 failures #2 (no limit on a whole day) and #3
// (the university calendar was ignored), and pinned sessions.
describe('buildPlan v2: holidays, a daily limit, pinned sessions', () => {
  it('plans nothing on a public holiday from the university calendar', () => {
    const plan = buildPlan(
      input([course('a', '2026-12-20', [1])], [block('tue', '16:00', '17:00')], {
        calendar: [{ name: 'Holiday', kind: 'holiday', start: '2026-12-08', end: '2026-12-08' }],
      }),
      MONDAY,
    );

    expect(lines(plan)).toEqual(['2026-12-15 16:00 60 a-t1']);
  });

  it('skips every day of a holiday that lasts several days', () => {
    const plan = buildPlan(
      input(
        [course('a', '2026-12-20', [2])],
        [block('tue', '16:00', '17:00'), block('wed', '16:00', '17:00')],
        {
          calendar: [
            { name: 'Long holiday', kind: 'holiday', start: '2026-12-08', end: '2026-12-09' },
          ],
        },
      ),
      MONDAY,
    );

    expect(lines(plan)).toEqual(['2026-12-15 16:00 60 a-t1', '2026-12-16 16:00 60 a-t1']);
  });

  it('still plans in breaks, reading week and the exam period', () => {
    const calendar: CalendarPeriod[] = [
      { name: 'Break', kind: 'break', start: '2026-12-08', end: '2026-12-08' },
      { name: 'Reading', kind: 'reading-week', start: '2026-12-09', end: '2026-12-09' },
      { name: 'Exams', kind: 'exam-period', start: '2026-12-10', end: '2026-12-10' },
    ];
    const plan = buildPlan(
      input(
        [course('a', '2026-12-11', [3], { hoursPerDay: 1 })],
        [
          block('tue', '16:00', '17:00'),
          block('wed', '16:00', '17:00'),
          block('thu', '16:00', '17:00'),
        ],
        { calendar },
      ),
      MONDAY,
    );

    expect(lines(plan)).toEqual([
      '2026-12-08 16:00 60 a-t1',
      '2026-12-09 16:00 60 a-t1',
      '2026-12-10 16:00 60 a-t1',
    ]);
  });

  it('keeps all courses together under the daily limit', () => {
    // Two courses with 4 hours a day each and a 9-hour Saturday: v1 filled all 8 hours.
    const plan = buildPlan(
      input(
        [course('a', '2026-12-13', [4]), course('b', '2026-12-13', [4])],
        [block('sat', '09:00', '18:00')],
        { dailyLimitHours: 3 },
      ),
      MONDAY,
    );

    expect(lines(plan)).toEqual([
      '2026-12-12 09:00 60 a-t1',
      '2026-12-12 10:00 60 a-t1',
      '2026-12-12 11:00 60 a-t1',
    ]);
    expect(plan.unplaced.map((u) => u.minutes)).toEqual([60, 240]);
  });

  it('uses a 30-minute session for the last half hour under the daily limit', () => {
    const plan = buildPlan(
      input([course('a', '2026-12-09', [2])], [block('tue', '16:00', '19:00')], {
        dailyLimitHours: 1.5,
      }),
      MONDAY,
    );

    expect(lines(plan)).toEqual(['2026-12-08 16:00 60 a-t1', '2026-12-08 17:00 30 a-t1']);
  });

  it("counts the sessions already in the plan towards the day's limit", () => {
    const data = input(
      [course('a', '2026-12-09', [1]), course('b', '2026-12-09', [1])],
      [block('tue', '16:00', '19:00')],
      { dailyLimitHours: 1 },
    );
    const first = buildPlan(data, MONDAY);
    // Course b got nothing on the first run; marking a's session done changes nothing for b.
    const marked = first.sessions.map((s) => ({ ...s, status: 'done' as const }));

    const again = buildPlan(data, MONDAY, marked);

    expect(lines(again)).toEqual(['2026-12-08 16:00 60 a-t1']);
    expect(again.unplaced).toMatchObject([{ target: { courseId: 'b' }, minutes: 60 }]);
  });

  it('has no daily limit when none is set', () => {
    const plan = buildPlan(
      input([course('a', '2026-12-09', [3])], [block('tue', '16:00', '19:00')]),
      MONDAY,
    );

    expect(plan.sessions.reduce((sum, s) => sum + s.minutes, 0)).toBe(180);
  });

  it('keeps a pinned session even when its work is no longer to do', () => {
    const data = input([course('a', '2026-12-09', [1])], [block('tue', '16:00', '17:00')]);
    const first = buildPlan(data, MONDAY);
    const pinned = first.sessions.map((s) => ({ ...s, pinned: true }));
    // The topic is now confident, which drops an unpinned planned session.
    const changed = input(
      [course('a', '2026-12-09', [1], { status: 'confident' })],
      data.availability.blocks,
    );

    const again = buildPlan(changed, MONDAY, pinned);

    expect(lines(again)).toEqual(['2026-12-08 16:00 60 a-t1']);
    expect(again.sessions[0].pinned).toBe(true);
  });

  it('plans new work around a pinned session, and counts it as covering its work', () => {
    const data = input([course('a', '2026-12-09', [2])], [block('tue', '16:00', '18:00')]);
    // A session pinned at 17:00, where v1 would put the second hour.
    const pinned: StudySession = {
      id: 'pinned',
      target: { kind: 'topic', courseId: 'a', topicId: 'a-t1' },
      date: '2026-12-08',
      start: '17:00',
      minutes: 60,
      status: 'planned',
      pinned: true,
    };

    const plan = buildPlan(data, MONDAY, [pinned]);

    expect(lines(plan)).toEqual(['2026-12-08 16:00 60 a-t1', '2026-12-08 17:00 60 a-t1']);
    expect(plan.sessions.find((s) => s.id === 'pinned')?.pinned).toBe(true);
  });
});

// Planner v2, part 2 (Dec 17): the self-assessment, "learning" topics and
// review sessions before each exam.
describe('buildPlan v2: self-assessment, learning topics, reviews', () => {
  it('plans half the hours for a topic that is already being learned', () => {
    const plan = buildPlan(
      input(
        [course('a', '2026-12-09', [3], { status: 'learning' })],
        [block('tue', '16:00', '19:00')],
      ),
      MONDAY,
    );

    // 3 hours → 1.5, rounded up to whole half hours.
    expect(lines(plan)).toEqual(['2026-12-08 16:00 60 a-t1', '2026-12-08 17:00 30 a-t1']);
  });

  it('uses a topic rating over the course rating', () => {
    const hard = { knowledge: 1, difficulty: 5 } as const;
    const a = course('a', '2026-12-09', [1, 1]);
    a.topics[1] = { ...a.topics[1], assessment: hard };

    const plan = buildPlan(input([a], [block('tue', '16:00', '17:00')]), MONDAY);

    // Only one hour fits: the hard topic gets it.
    expect(lines(plan)).toEqual(['2026-12-08 16:00 60 a-t2']);
  });

  it('starts a course rated hard and little known before an easy one with the same exam', () => {
    const easy = course('a', '2026-12-09', [1], { assessment: { knowledge: 5, difficulty: 1 } });
    const hard = course('b', '2026-12-09', [1], { assessment: { knowledge: 1, difficulty: 5 } });

    const plan = buildPlan(input([easy, hard], [block('tue', '16:00', '18:00')]), MONDAY);

    expect(lines(plan)).toEqual(['2026-12-08 16:00 60 b-t1', '2026-12-08 17:00 60 a-t1']);
  });

  it('still works on an earlier exam first, however hard the later one is', () => {
    const soon = course('a', '2026-12-09', [1]);
    // Rated as hard as it gets: treated as 4 days earlier, still after the 9th.
    const later = course('b', '2026-12-16', [1], { assessment: { knowledge: 1, difficulty: 5 } });

    const plan = buildPlan(input([soon, later], [block('tue', '16:00', '17:00')]), MONDAY);

    expect(lines(plan)[0]).toBe('2026-12-08 16:00 60 a-t1');
  });

  function reviewLines(plan: Plan): string[] {
    return plan.sessions
      .filter((s) => s.target.kind === 'review')
      .map((s) => `${s.date} ${s.start} ${s.minutes} review`);
  }

  it('puts a review session first on each of the last 2 study days before an exam', () => {
    const data = {
      ...input(
        [course('a', '2026-12-11', [2])],
        [
          block('mon', '16:00', '18:00'),
          block('wed', '16:00', '18:00'),
          block('thu', '16:00', '18:00'),
        ],
      ),
      reviewDays: 2,
    };

    const plan = buildPlan(data, MONDAY);

    expect(reviewLines(plan)).toEqual(['2026-12-09 16:00 60 review', '2026-12-10 16:00 60 review']);
    expect(lines(plan)).toContain('2026-12-07 16:00 60 a-t1');
  });

  it('plans no review for a course with every topic confident', () => {
    const data = {
      ...input(
        [course('a', '2026-12-11', [2], { status: 'confident' })],
        [block('thu', '16:00', '18:00')],
      ),
      reviewDays: 2,
    };

    expect(buildPlan(data, MONDAY).sessions).toEqual([]);
  });

  it('keeps a review under the daily limit, and makes none without room', () => {
    const data = {
      ...input([course('a', '2026-12-09', [1])], [block('tue', '16:00', '18:00')], {
        dailyLimitHours: 0.5,
      }),
      reviewDays: 1,
    };

    const plan = buildPlan(data, MONDAY);

    expect(reviewLines(plan)).toEqual(['2026-12-08 16:00 30 review']);
  });

  it('places the review again in the same spot when re-planning, not twice', () => {
    const data = {
      ...input([course('a', '2026-12-09', [1])], [block('tue', '16:00', '18:00')]),
      reviewDays: 1,
    };
    const first = buildPlan(data, MONDAY);

    const again = buildPlan(data, MONDAY, first.sessions);

    expect(again).toEqual(first);
    expect(reviewLines(again)).toEqual(['2026-12-08 16:00 60 review']);
  });

  it('keeps a review that was marked done', () => {
    const data = {
      ...input([course('a', '2026-12-09', [1])], [block('tue', '16:00', '18:00')]),
      reviewDays: 1,
    };
    const first = buildPlan(data, MONDAY);
    const marked = first.sessions.map((s) =>
      s.target.kind === 'review' ? { ...s, status: 'done' as const } : s,
    );

    const again = buildPlan(data, MONDAY, marked);

    expect(again.sessions.filter((s) => s.target.kind === 'review').map((s) => s.status)).toEqual([
      'done',
    ]);
  });
});

// The problems found in the final review (Dec 22), rules 13–16.
describe('buildPlan: the plan follows changes after something was marked', () => {
  const blocks = [block('tue', '16:00', '20:00'), block('thu', '16:00', '20:00')];
  const before = input([course('a', '2026-12-21', [4])], blocks);

  /** The saved plan: an hour on the 8th, 10th, 15th and 17th. */
  function saved(): StudySession[] {
    return buildPlan(before, MONDAY).sessions;
  }

  function dates(plan: Plan): string[] {
    return [...new Set(plan.sessions.map((s) => s.date))];
  }

  function minutes(plan: Plan): number {
    return plan.sessions.reduce((sum, s) => sum + s.minutes, 0);
  }

  it('moves sessions that are after an exam that was brought forward', () => {
    const plan = buildPlan(input([course('a', '2026-12-15', [4])], blocks), MONDAY, saved());

    expect(dates(plan)).toEqual(['2026-12-08', '2026-12-10']);
    expect(minutes(plan)).toBe(240);
    expect(plan.unplaced).toEqual([]);
  });

  it('moves sessions off a day that became busy, and leaves the others', () => {
    const data = input([course('a', '2026-12-21', [4])], blocks, {
      busyDays: [{ date: '2026-12-10' }],
    });

    const plan = buildPlan(data, MONDAY, saved());

    expect(dates(plan)).toEqual(['2026-12-08', '2026-12-15', '2026-12-17']);
    expect(minutes(plan)).toBe(240);
    for (const session of saved().filter((s) => s.date !== '2026-12-10')) {
      expect(plan.sessions).toContainEqual(session);
    }
  });

  it('drops sessions outside the free time, and reports their work', () => {
    const plan = buildPlan(input([course('a', '2026-12-21', [4])], []), MONDAY, saved());

    expect(plan.sessions).toEqual([]);
    expect(plan.unplaced).toMatchObject([{ minutes: 240, reason: 'out-of-time' }]);
  });

  it('follows a lower daily limit', () => {
    const data = input([course('a', '2026-12-21', [4])], blocks, { dailyLimitHours: 0.5 });

    const plan = buildPlan(data, MONDAY, saved());

    expect(plan.sessions.map((s) => s.minutes)).toEqual([30, 30, 30, 30]);
  });

  it('keeps a pinned session on a day that became busy: the user chose it', () => {
    const data = input([course('a', '2026-12-21', [4])], blocks, {
      busyDays: [{ date: '2026-12-10' }],
    });
    const pinned = saved().map((s) => (s.date === '2026-12-10' ? { ...s, pinned: true } : s));

    expect(buildPlan(data, MONDAY, pinned).sessions).toEqual(pinned);
  });

  it("doesn't count a pinned session after the exam as covering work", () => {
    const pinned = saved().map((s) => (s.date === '2026-12-17' ? { ...s, pinned: true } : s));

    const plan = buildPlan(input([course('a', '2026-12-15', [4])], blocks), MONDAY, pinned);

    // Four hours before the exam, and the pinned one still where the user put it.
    expect(dates(plan)).toEqual(['2026-12-08', '2026-12-10', '2026-12-17']);
    expect(minutes(plan)).toBe(300);
  });

  it('plans the work of a past session that was never marked again, and still shows it', () => {
    const plan = buildPlan(before, '2026-12-09', saved());

    expect(plan.sessions[0]).toEqual(saved()[0]);
    const ahead = plan.sessions.filter((s) => s.date >= '2026-12-09');
    expect(ahead.reduce((sum, s) => sum + s.minutes, 0)).toBe(240);
  });

  it('drops the extra sessions once that past session is marked done after all', () => {
    const replanned = buildPlan(before, '2026-12-09', saved()).sessions;
    const marked = replanned.map((s) =>
      s.date === '2026-12-08' ? { ...s, status: 'done' as const } : s,
    );

    const plan = buildPlan(before, '2026-12-09', marked);

    expect(minutes(plan)).toBe(240);
  });

  it('plans nothing for an exam or deadline that has passed, and reports nothing', () => {
    const project: Project = {
      id: 'p1',
      courseId: 'a',
      title: 'Report',
      deadline: '2026-12-01',
      estimatedHours: 6,
      status: 'learning',
    };
    const data = input([course('a', '2026-12-01', [4])], blocks, { projects: [project] });

    expect(buildPlan(data, MONDAY)).toEqual({ sessions: [], unplaced: [] });
  });
});

describe('buildPlan: nothing is reported as not fitting while there is still room', () => {
  it('uses free evenings beyond the pace when the days are uneven', () => {
    // Saturday 12th to Wednesday 16th: 9 free hours on the weekend days, 1 on the
    // weekdays. The even pace is 2 hours a day, which Monday and Tuesday don't have.
    const plan = buildPlan(
      input(
        [course('a', '2026-12-16', [8])],
        [
          block('sat', '10:00', '19:00'),
          block('sun', '10:00', '19:00'),
          block('mon', '18:00', '19:00'),
          block('tue', '18:00', '19:00'),
        ],
      ),
      '2026-12-12',
    );

    expect(plan.unplaced).toEqual([]);
  });

  it('gives the same plan when it is run again on its own result, for 300 random weeks', () => {
    // A small seeded generator, so a failure can be repeated (Math.random couldn't be).
    let seed = 1;
    const random = (max: number) => {
      seed = (seed * 16807) % 2147483647;
      return seed % max;
    };
    const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

    for (let i = 0; i < 300; i++) {
      const courses = ['a', 'b', 'c'].map((id) =>
        course(id, `2026-12-${10 + random(20)}`, [1 + random(8), 1 + random(8) / 2], {
          hoursPerDay: 1 + random(4),
        }),
      );
      const blocks = weekdays
        .filter(() => random(3) > 0)
        .map((day) => block(day, `${10 + random(6)}:00`, `${17 + random(5)}:30`));
      const data = {
        ...input(courses, blocks, random(2) === 0 ? { dailyLimitHours: 1 + random(5) } : {}),
        reviewDays: 2,
      };
      const first = buildPlan(data, MONDAY);

      // Nothing moves, and nothing "didn't fit" that a second look can place.
      expect(buildPlan(data, MONDAY, first.sessions), `random week ${i}`).toEqual(first);
    }
  });
});

describe('buildPlan: hours that are already done, or not in half hours', () => {
  /** One topic of 4 hours that became "learning" on Tuesday 8th, after 2 hours of sessions. */
  function learning(learningSince?: IsoDate): PlanInput {
    const a = course('a', '2026-12-21', [4], { status: 'learning' });
    if (learningSince !== undefined) {
      a.topics[0].learningSince = learningSince;
    }
    return input([a], [block('tue', '16:00', '20:00'), block('thu', '16:00', '20:00')]);
  }
  const doneOnTuesday: StudySession[] = ['16:00', '17:00'].map((start) => ({
    id: `2026-12-08-${start}`,
    target: { kind: 'topic', courseId: 'a', topicId: 'a-t1' },
    date: '2026-12-08',
    start,
    minutes: 60,
    status: 'done',
    pinned: false,
  }));

  function planned(data: PlanInput): number {
    return buildPlan(data, '2026-12-09', doneOnTuesday)
      .sessions.filter((s) => s.status === 'planned')
      .reduce((sum, s) => sum + s.minutes, 0);
  }

  it('halves only what was left when the topic became "learning"', () => {
    expect(planned(learning('2026-12-08'))).toBe(60); // (4 − 2) / 2
  });

  it('counts sessions done since then in full', () => {
    expect(planned(learning('2026-12-07'))).toBe(0); // 4 / 2 − 2
    expect(planned(learning())).toBe(0); // "learning" from the start
  });

  it('rounds the work up to whole half hours, so no unplannable piece is left', () => {
    const plan = buildPlan(
      input([course('a', '2026-12-09', [0.7])], [block('tue', '16:00', '19:00')]),
      MONDAY,
    );

    expect(lines(plan)).toEqual(['2026-12-08 16:00 60 a-t1']);
    expect(plan.unplaced).toEqual([]);
  });
});
