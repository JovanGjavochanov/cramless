// Moving one session to another day, without reshuffling the rest of the plan.
//
// The moved session goes to the first time that's free on the new day, and is
// pinned there, because the student chose that day. When the day is full, the
// last planned sessions of that day make room, as few as possible. They're only
// taken out here: buildPlan sees their work isn't covered any more and plans it
// again, often in the gap the moved session left. All other sessions stay.
//
// Three kinds of sessions never make room: marked ones, pinned ones, and reviews
// (they belong to the last days before an exam, so they can't go elsewhere).
//
// Pure TypeScript with no Angular imports, like plan.ts.
import { IsoDate, LocalTime, SessionTarget, StudySession } from '../core/models';
import { minutesOfDay, timeAfter } from './dates';
import { firstFree, Interval, StudyDay, studyDays } from './free-time';
import { courseOf } from './bookings';
import { PlanInput } from './plan-types';

/** A day a session can move to, and the time it would get there. */
export interface MovePlace {
  date: IsoDate;
  start: LocalTime;
}

/** Only what's still to come can move, and reviews belong to the days before their exam. */
export function canMove(session: StudySession, today: IsoDate): boolean {
  return session.status === 'planned' && session.date >= today && session.target.kind !== 'review';
}

/** The exam or deadline a session's work is for, or null when there's none (any more). */
export function deadlineOf(target: SessionTarget, input: PlanInput): IsoDate | null {
  if (target.kind === 'project') {
    return input.projects.find((p) => p.id === target.projectId)?.deadline ?? null;
  }
  return input.courses.find((c) => c.id === target.courseId)?.exam?.date ?? null;
}

/** Every other day before its deadline that has room for this session. */
export function movePlaces(
  input: PlanInput,
  today: IsoDate,
  sessions: readonly StudySession[],
  session: StudySession,
): MovePlace[] {
  const deadline = deadlineOf(session.target, input);
  if (deadline === null || !canMove(session, today)) {
    return [];
  }
  return studyDays(input.availability, today, deadline)
    .filter((day) => day.date !== session.date)
    .flatMap((day) => {
      const room = makeRoom(input, day, sessions, session);
      return room === null ? [] : [{ date: day.date, start: room.start }];
    });
}

/**
 * The moved session at its new time, and the sessions that stay, for buildPlan to
 * plan again what had to make room. Null when it can't move there.
 */
export function moveSession(
  input: PlanInput,
  today: IsoDate,
  sessions: readonly StudySession[],
  session: StudySession,
  date: IsoDate,
): { moved: StudySession; others: StudySession[] } | null {
  const deadline = deadlineOf(session.target, input);
  if (deadline === null || !canMove(session, today) || date === session.date) {
    return null;
  }
  const day = studyDays(input.availability, today, deadline).find((d) => d.date === date);
  const room = day === undefined ? null : makeRoom(input, day, sessions, session);
  if (room === null) {
    return null;
  }
  const { start, kept } = room;
  // The id is made from the date and time (see place-sessions.ts), so a moved
  // session gets a new one. With the old id, a session planned in the gap it left
  // would get the same.
  const moved: StudySession = { ...session, id: `${date}-${start}`, date, start, pinned: true };
  const otherDays = sessions.filter((s) => s.id !== session.id && s.date !== date);
  return { moved, others: [...otherDays, ...kept] };
}

/** The time a session gets on a day, and the sessions of that day that can stay. */
function makeRoom(
  input: PlanInput,
  day: StudyDay,
  sessions: readonly StudySession[],
  session: StudySession,
): { start: LocalTime; kept: StudySession[] } | null {
  const onDay = sessions.filter((s) => s.date === day.date);
  const staysPut = (s: StudySession) =>
    s.status !== 'planned' || s.pinned || s.target.kind === 'review';
  const fixed = onDay.filter(staysPut);
  const flexible = onDay.filter((s) => !staysPut(s)).sort((a, b) => a.start.localeCompare(b.start));

  // First try with every session staying, then with one fewer each time.
  for (let count = flexible.length; count >= 0; count--) {
    const kept = [...fixed, ...flexible.slice(0, count)];
    const start = withinLimits(input, [...kept, session])
      ? firstFree(day, kept.map(timeOf), session.minutes)
      : null;
    if (start !== null) {
      return { start: timeAfter('00:00', start), kept };
    }
  }
  return null;
}

/** Whether one day's sessions fit the course's hours a day and the limit for all courses. */
function withinLimits(input: PlanInput, onDay: readonly StudySession[]): boolean {
  const minutesOf = (sessions: readonly StudySession[]) =>
    sessions.filter((s) => s.status !== 'missed').reduce((sum, s) => sum + s.minutes, 0);
  const dayLimit = (input.availability.dailyLimitHours ?? Infinity) * 60;
  return (
    minutesOf(onDay) <= dayLimit &&
    input.courses.every(
      (course) =>
        minutesOf(onDay.filter((s) => courseOf(s.target, input) === course.id)) <=
        course.hoursPerDay * 60,
    )
  );
}

function timeOf(session: StudySession): Interval {
  const start = minutesOfDay(session.start);
  return { start, end: start + session.minutes };
}
