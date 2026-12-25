// The planner on real data: the UACS preset (my 5 courses and the Internet
// Programming project) and my free time. Instead of exact sessions, these
// tests check the rules every plan must keep, whatever the data.
//
// Two things are stand-ins until the real ones exist:
// - The exam dates. UACS hasn't announced them; they're spread over the
//   official exam week (18–25 January 2027), skipping Epiphany on the 19th.
// - The free time. It's my week as I described it in the plan ("after classes
//   on weekdays, weekends until about 20:00–21:00"). Swap it for what I enter
//   on the Availability page once it's in.
import presetFile from '../../../public/presets/uacs-cs-sem5.json';
import { AvailabilityBlock, Course, StudySession } from '../core/models';
import { parsePreset } from '../data/parse-preset';
import { blockMinutes } from '../availability/availability-rules';
import { addDays, timeAfter, weekdayOf } from './dates';
import { buildPlan } from './plan';
import { Plan, PlanInput } from './plan-types';

const TODAY = '2026-12-06';

const EXAM_DATES: Record<string, string> = {
  'csci-3401': '2027-01-18',
  'csci-3511': '2027-01-20',
  'csci-3701': '2027-01-21',
  'csci-3711': '2027-01-22',
  'csci-3801': '2027-01-25',
};

/** Free time around my timetable (Mon 15:30–21, Tue 16–18, Wed 16–20, Thu 9–13:30, Fri 17–21). */
const MY_WEEK: AvailabilityBlock[] = [
  { id: 'mon', weekday: 'mon', start: '10:00', end: '15:00' },
  { id: 'tue', weekday: 'tue', start: '18:30', end: '21:30' },
  { id: 'wed', weekday: 'wed', start: '20:30', end: '22:30' },
  { id: 'thu', weekday: 'thu', start: '14:30', end: '20:00' },
  { id: 'fri', weekday: 'fri', start: '11:00', end: '16:00' },
  { id: 'sat', weekday: 'sat', start: '11:00', end: '20:00' },
  { id: 'sun', weekday: 'sun', start: '11:00', end: '20:00' },
];

function realInput(): PlanInput {
  const preset = parsePreset(presetFile);
  if (!preset.ok) {
    throw new Error(preset.errors.join('\n'));
  }
  const courses: Course[] = preset.value.courses.map((course) => ({
    ...course,
    exam: { date: EXAM_DATES[course.id], start: '09:00' },
  }));
  return {
    courses,
    projects: preset.value.projects,
    availability: { blocks: MY_WEEK, busyDays: [], calendar: preset.value.calendar },
    reviewDays: 2, // as the app plans
  };
}

function courseOf({ target }: StudySession, data: PlanInput): string {
  if (target.kind !== 'project') {
    return target.courseId; // a topic or a review
  }
  return data.projects.find((p) => p.id === target.projectId)?.courseId ?? '';
}

describe('the planner on my real courses and week', () => {
  let data: PlanInput;
  let plan: Plan;

  beforeAll(() => {
    data = realInput();
    plan = buildPlan(data, TODAY);
  });

  it('plans every session before its exam or deadline', () => {
    for (const session of plan.sessions) {
      const { target } = session;
      const lastDay =
        target.kind !== 'project'
          ? EXAM_DATES[target.courseId]
          : data.projects.find((p) => p.id === target.projectId)?.deadline;
      expect(session.date < (lastDay ?? '')).toBe(true);
    }
  });

  it('puts every session inside a free block, from today on', () => {
    for (const session of plan.sessions) {
      expect(session.date >= TODAY).toBe(true);
      const block = MY_WEEK.find(
        (b) =>
          b.weekday === weekdayOf(session.date) &&
          b.start <= session.start &&
          session.start < b.end,
      );
      expect(block).toBeDefined();
      expect(blockMinutes({ ...block!, start: session.start })).toBeGreaterThanOrEqual(
        session.minutes,
      );
    }
  });

  it('never puts two sessions at the same time', () => {
    const starts = plan.sessions.map((s) => `${s.date} ${s.start}`);
    expect(new Set(starts).size).toBe(starts.length);
  });

  it("never goes over a course's hours a day", () => {
    const minutesPerCourseDay = new Map<string, number>();
    for (const session of plan.sessions) {
      const key = `${courseOf(session, data)} ${session.date}`;
      minutesPerCourseDay.set(key, (minutesPerCourseDay.get(key) ?? 0) + session.minutes);
    }
    for (const [key, minutes] of minutesPerCourseDay) {
      const course = data.courses.find((c) => c.id === key.split(' ')[0]);
      expect(minutes).toBeLessThanOrEqual((course?.hoursPerDay ?? 0) * 60);
    }
  });

  it('accounts for every minute of work: planned or reported as left over', () => {
    const topicMinutes = data.courses
      .flatMap((c) => c.topics)
      .filter((t) => t.status !== 'confident')
      .reduce((sum, t) => sum + t.estimatedHours * 60, 0);
    const projectMinutes = data.projects.reduce((sum, p) => sum + p.estimatedHours * 60, 0);
    // Reviews are extra time on top of the work, so they're counted apart.
    const work = plan.sessions.filter((s) => s.target.kind !== 'review');
    const planned = work.reduce((sum, s) => sum + s.minutes, 0);
    const left = plan.unplaced.reduce((sum, u) => sum + u.minutes, 0);

    expect(planned + left).toBe(topicMinutes + projectMinutes);
  });

  it('reviews each course on its last 2 study days before the exam', () => {
    for (const course of data.courses) {
      const reviews = plan.sessions.filter(
        (s) => s.target.kind === 'review' && s.target.courseId === course.id,
      );
      expect(reviews.length).toBe(2);
      expect(reviews.every((s) => s.date < EXAM_DATES[course.id])).toBe(true);
    }
  });

  // v1 failure #1: Data Security was finished on Dec 24 for a Jan 18 exam.
  it('keeps every course going into the week before its exam', () => {
    for (const course of data.courses) {
      const exam = EXAM_DATES[course.id];
      const days = plan.sessions
        .filter((s) => s.target.kind === 'topic' && s.target.courseId === course.id)
        .map((s) => s.date);
      const last = days.reduce((a, b) => (b > a ? b : a), '');
      expect(last >= addDays(exam, -7), `${course.id}: last session ${last}`).toBe(true);
    }
  });

  it('re-plans a missed day without moving anything else or overlapping', () => {
    const firstDay = plan.sessions[0].date;
    const marked = plan.sessions.map((s) =>
      s.date === firstDay ? { ...s, status: 'missed' as const } : s,
    );

    const again = buildPlan(data, addDays(firstDay, 1), marked);

    for (const before of marked) {
      expect(again.sessions).toContainEqual(before);
    }
    // No two sessions on the same day overlap (sorted by start, each ends before the next starts).
    for (const [i, s] of again.sessions.entries()) {
      const next = again.sessions[i + 1];
      if (next?.date === s.date) {
        expect(timeAfter(s.start, s.minutes) <= next.start, `${s.date} ${s.start}`).toBe(true);
      }
    }
  });

  it('uses only 30- to 60-minute sessions', () => {
    expect(plan.sessions.every((s) => s.minutes >= 30 && s.minutes <= 60)).toBe(true);
  });
});
