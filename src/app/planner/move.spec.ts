// Moving a session, always checked together with buildPlan: the point is what the
// whole plan looks like after the move. "Today" is Monday 7 December 2026.
import { Course, StudySession } from '../core/models';
import { movePlaces, moveSession } from './move';
import { buildPlan } from './plan';
import { PlanInput } from './plan-types';

const MONDAY = '2026-12-07';

function course(id: string, exam: string, topicHours: number, hoursPerDay = 4): Course {
  return {
    id,
    code: id.toUpperCase(),
    name: `Course ${id}`,
    ects: 6,
    hoursPerDay,
    exam: { date: exam, start: '09:00' },
    topics: [{ id: `${id}-t`, title: id, estimatedHours: topicHours, status: 'not-started' }],
    gradeComponents: [],
    assessment: { knowledge: 3, difficulty: 3 },
  };
}

/** Free from 16:00 to `end` on Tuesday, Wednesday and Thursday. */
function input(courses: Course[], end = '18:00', extra: Partial<PlanInput> = {}): PlanInput {
  return {
    courses,
    projects: [],
    availability: {
      blocks: (['tue', 'wed', 'thu'] as const).map((weekday) => ({
        id: weekday,
        weekday,
        start: '16:00',
        end,
      })),
      busyDays: [],
      calendar: [],
    },
    ...extra,
  };
}

function lines(sessions: readonly StudySession[]): string[] {
  return sessions.map((s) => {
    const what = s.target.kind === 'topic' ? s.target.courseId : s.target.kind;
    return `${s.date.slice(8)} ${s.start} ${s.minutes} ${what}${s.pinned ? ' pinned' : ''}`;
  });
}

function find(sessions: readonly StudySession[], id: string): StudySession {
  const session = sessions.find((s) => s.id === id);
  if (session === undefined) {
    throw new Error(`no session "${id}" in ${sessions.map((s) => s.id).join(', ')}`);
  }
  return session;
}

/** Moves a session and plans again, as the app does. */
function planAfterMove(data: PlanInput, id: string, date: string) {
  const before = buildPlan(data, MONDAY).sessions;
  const move = moveSession(data, MONDAY, before, find(before, id), date);
  return move === null ? null : buildPlan(data, MONDAY, [...move.others, move.moved]);
}

describe('moveSession', () => {
  it('moves a session to the first free time of the day, pins it, and moves nothing else', () => {
    const data = input([course('a', '2026-12-11', 3)]); // an hour on each of the 3 days
    expect(lines(buildPlan(data, MONDAY).sessions)).toEqual([
      '08 16:00 60 a',
      '09 16:00 60 a',
      '10 16:00 60 a',
    ]);

    const after = planAfterMove(data, '2026-12-08-16:00', '2026-12-10');

    expect(lines(after?.sessions ?? [])).toEqual([
      '09 16:00 60 a',
      '10 16:00 60 a',
      '10 17:00 60 a pinned',
    ]);
    expect(after?.unplaced).toEqual([]);
  });

  it('swaps with a planned session when the day is full', () => {
    // One free hour a day, and as much work as there is time.
    const data = input([course('a', '2026-12-11', 1), course('b', '2026-12-11', 2)], '17:00');
    const before = buildPlan(data, MONDAY).sessions;

    const after = planAfterMove(data, '2026-12-10-16:00', '2026-12-08');

    expect(lines(before)).toEqual([
      '08 16:00 30 a',
      '08 16:30 30 b',
      '09 16:00 30 a',
      '09 16:30 30 b',
      '10 16:00 60 b',
    ]);
    // Tuesday's two half hours made room, and now fill the hour b left on Thursday.
    expect(lines(after?.sessions ?? [])).toEqual([
      '08 16:00 60 b pinned',
      '09 16:00 30 a',
      '09 16:30 30 b',
      '10 16:00 30 a',
      '10 16:30 30 b',
    ]);
    expect(after?.unplaced).toEqual([]);
  });

  it('gives up as few sessions as it can, the last ones of the day first', () => {
    const data = input([course('a', '2026-12-10', 4), course('b', '2026-12-11', 1)]);
    const before = buildPlan(data, MONDAY).sessions;
    expect(lines(before)).toEqual([
      '08 16:00 60 a',
      '08 17:00 60 a',
      '09 16:00 60 a',
      '09 17:00 60 a',
      '10 16:00 60 b',
    ]);

    const move = moveSession(data, MONDAY, before, find(before, '2026-12-10-16:00'), '2026-12-08');

    expect(lines(move ? [move.moved] : [])).toEqual(['08 17:00 60 b pinned']);
    expect(lines(move?.others ?? [])).toEqual(['09 16:00 60 a', '09 17:00 60 a', '08 16:00 60 a']);
  });

  it('reports the work that no longer fits after the move', () => {
    const data = input([course('a', '2026-12-10', 4), course('b', '2026-12-11', 1)]);

    const after = planAfterMove(data, '2026-12-10-16:00', '2026-12-08');

    // a's exam is on Thursday, so its hour can't use the gap b left there.
    expect(after?.unplaced.map((work) => [work.minutes, work.reason])).toEqual([
      [60, 'out-of-time'],
    ]);
  });

  it('never puts it on or after the exam, on a busy day, or where it already is', () => {
    const data = input([course('a', '2026-12-10', 2)]);
    expect(planAfterMove(data, '2026-12-08-16:00', '2026-12-10')).toBeNull();
    expect(planAfterMove(data, '2026-12-08-16:00', '2026-12-07')).toBeNull(); // no free time
    expect(planAfterMove(data, '2026-12-08-16:00', '2026-12-08')).toBeNull();

    const busy = {
      ...data,
      availability: { ...data.availability, busyDays: [{ date: '2026-12-09', reason: 'Trip' }] },
    };
    expect(planAfterMove(busy, '2026-12-08-16:00', '2026-12-09')).toBeNull();
  });

  it('leaves pinned and marked sessions alone, and refuses a day they fill', () => {
    const data = input([course('a', '2026-12-11', 3)], '17:00');
    const before = buildPlan(data, MONDAY).sessions;
    const [tuesday, ...rest] = before;
    const session = find(before, '2026-12-10-16:00');

    const pinned = [{ ...tuesday, pinned: true }, ...rest];
    const done = [{ ...tuesday, status: 'done' as const }, ...rest];

    expect(moveSession(data, MONDAY, pinned, session, '2026-12-08')).toBeNull();
    expect(moveSession(data, MONDAY, done, session, '2026-12-08')).toBeNull();
  });

  it("keeps the course's hours a day: a session makes room even when there's free time", () => {
    const data = input([course('a', '2026-12-11', 3, 1)]); // at most 1 hour of a per day

    const after = planAfterMove(data, '2026-12-08-16:00', '2026-12-10');

    expect(lines(after?.sessions ?? [])).toEqual([
      '08 16:00 30 a', // Thursday's hour, planned again in the gap (in halves: the pace)
      '08 16:30 30 a',
      '09 16:00 60 a',
      '10 16:00 60 a pinned',
    ]);
  });

  it('keeps the limit for all courses together', () => {
    const data = input([course('a', '2026-12-11', 3), course('b', '2026-12-11', 3)]);
    const limited = { ...data, availability: { ...data.availability, dailyLimitHours: 2 } };

    const after = planAfterMove(limited, '2026-12-08-16:00', '2026-12-10');

    for (const date of ['2026-12-08', '2026-12-09', '2026-12-10']) {
      const minutes = after?.sessions
        .filter((s) => s.date === date)
        .reduce((sum, s) => sum + s.minutes, 0);
      expect(minutes).toBe(120);
    }
    expect(after?.unplaced).toEqual([]);
  });

  it('does not move a review, and never pushes one out', () => {
    const data = input([course('a', '2026-12-11', 2)], '17:00', { reviewDays: 1 });
    const before = buildPlan(data, MONDAY).sessions;
    const review = find(before, '2026-12-10-16:00');
    expect(review.target.kind).toBe('review');

    expect(movePlaces(data, MONDAY, before, review)).toEqual([]);
    expect(
      moveSession(data, MONDAY, before, find(before, '2026-12-08-16:00'), '2026-12-10'),
    ).toBeNull();
  });

  it('never gives two sessions the same id, or the saved plan could not be read again', () => {
    const data = input([course('a', '2026-12-11', 3)], '17:00');

    const after = planAfterMove(data, '2026-12-08-16:00', '2026-12-10');

    const ids = after?.sessions.map((s) => s.id) ?? [];
    // The gap is filled by new sessions, the first at the moved session's old time.
    expect(ids).toEqual([
      '2026-12-08-16:00',
      '2026-12-08-16:30',
      '2026-12-09-16:00',
      '2026-12-10-16:00',
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('movePlaces', () => {
  it('lists the days before the exam with the time it would get on each', () => {
    const data = input([course('a', '2026-12-16', 4)]);
    const before = buildPlan(data, MONDAY).sessions;

    expect(movePlaces(data, MONDAY, before, find(before, '2026-12-08-16:00'))).toEqual([
      { date: '2026-12-09', start: '17:00' },
      { date: '2026-12-10', start: '17:00' },
      { date: '2026-12-15', start: '17:00' },
    ]);
  });

  it('offers nothing for a session that is marked or in the past', () => {
    const data = input([course('a', '2026-12-16', 4)]);
    const before = buildPlan(data, MONDAY).sessions;
    const session = find(before, '2026-12-08-16:00');

    expect(movePlaces(data, MONDAY, before, { ...session, status: 'done' })).toEqual([]);
    expect(movePlaces(data, '2026-12-09', before, session)).toEqual([]);
  });
});
