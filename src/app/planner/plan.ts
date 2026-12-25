// The planner: turns courses, projects and free time into study sessions.
//
// The approach is greedy, earliest deadline first (EDF):
// 1. Every piece of work (a topic that isn't "confident", or a project) becomes
//    a task with a deadline: the exam date or the project deadline. Work has to
//    be done by the day before, so nothing is planned on the day itself.
// 2. Tasks are sorted by deadline (made more precise by rule 11).
// 3. Going day by day from today, each free block is filled from its start:
//    every session goes to the first unfinished task, in that order, that
//    may still be worked on that day and whose course still has time left
//    under its "hours a day".
// 4. Sessions are 30 or 60 minutes: the time is rounded down to whole half
//    hours, so a 45-minute gap gets 30 and the last 1–29 minutes of a block
//    stay free. Topic hours come in half hours, so no tiny piece is left over.
// 5. Work is spread out up to the deadline (fix for v1 failure #1, Dec 7):
//    each morning, the work left for a course and deadline is divided by the
//    study days left before that deadline, and that's the most the course gets
//    today (its "pace"). Without this, a course with 4 hours a day was done
//    weeks early, with nothing in the days before the exam.
// 6. Re-planning (Dec 9): the sessions already in the plan can be passed in.
//    They stay exactly where they are while they're still possible (rule 13),
//    so marking one session missed never moves another. Done and planned
//    sessions count as covering their work; missed ones don't, so their work is
//    left over. Only that left-over work is planned, in the free time around
//    the sessions that are kept.
//
// Planner v2, part 1 (Dec 16), for the v1 failures in DEVLOG.md (2026-12-06):
// 7. Nothing is planned on public holidays from the university calendar
//    (failure #3). Breaks, reading week and the exam period are normal days:
//    that's when there's the most time to study.
// 8. An optional daily limit for all courses together (failure #2): without it,
//    two courses with 4 hours a day each filled a whole Saturday.
// 9. A pinned session is kept even once its work is covered, e.g. after the
//    topic is marked confident. The user chose that time, so the planner
//    doesn't take it away.
//
// Planner v2, part 2 (Dec 17), for v1 failure #6 (the self-assessment was ignored):
// 10. A topic marked "learning" needs half its estimated hours (rounded up to
//     whole half hours): part of the work is already done. Sessions done
//     before it was marked "learning" come off first, and only the rest is
//     halved, so the same work isn't counted twice.
// 11. Rated hard and little known goes first. Each task gets a "priority date":
//     its deadline moved earlier by (difficulty − knowledge) days, 0 to 4, from
//     the topic's own rating or else the course's. Tasks are worked on in
//     priority-date order; the real deadline still decides when work must stop
//     and how the pace is spread.
// 12. Review sessions: on each of the last `reviewDays` study days before an
//     exam, the course gets one review (up to an hour) at the first free time
//     of the day, before any new material. A course whose topics are all
//     confident gets none. Planned reviews are placed again on every run, so
//     they're never doubled; a review marked done, missed or pinned is kept.
//
// Fixes after the final review (Dec 22):
// 13. A planned session that isn't pinned is only kept while it's still
//     possible: before its deadline, inside today's free time, under the daily
//     limits, and with work left for it to cover. Before this, the plan never
//     followed a moved exam or a new busy day once something was marked.
// 14. A past session that was never marked covers nothing. It stays in the plan,
//     so it can still be marked, but its work is planned again until then.
// 15. The pace (rule 5) is a preference, not a limit. Work that's still left
//     after the paced run is placed in a second run without it. With uneven days
//     (1 hour on weekdays, 9 at the weekend) work was reported as not fitting
//     while whole evenings were still free.
// 16. Once an exam or deadline has passed, there's nothing left to plan for it.
//
// Pure TypeScript with no Angular imports: the same input always gives the same
// plan, and the input is never changed.
//
// buildPlan below only puts the steps in order. Each step has its own file:
// tasks.ts, keep-sessions.ts and place-sessions.ts. bookings.ts remembers which
// times are taken and how much of each daily limit is used.
import { IsoDate, StudySession } from '../core/models';
import { Bookings } from './bookings';
import { studyDays } from './free-time';
import { byTime, keepSessions } from './keep-sessions';
import { placeReviews, placeWork } from './place-sessions';
import { Plan, PlanInput, UnplacedWork } from './plan-types';
import { collectTasks } from './tasks';

/**
 * The plan from `today` on. `existing` is the plan so far, with what the user
 * marked done or missed; leave it out for a plan from scratch.
 */
export function buildPlan(
  input: PlanInput,
  today: IsoDate,
  existing: readonly StudySession[] = [],
): Plan {
  // 1. What still has to be studied, most urgent first.
  const { tasks, undated } = collectTasks(input, today, existing);
  const lastDeadline = tasks.reduce((last, t) => (t.deadline > last ? t.deadline : last), today);
  const days = studyDays(input.availability, today, lastDeadline);

  // The steps below share these two: each one books the time of its sessions,
  // and takes the work they cover off the tasks.
  const bookings = new Bookings(input);

  // 2. Keep what's already in the plan and still possible (rules 6, 9, 13 and 14).
  const kept = keepSessions(existing, input, today, tasks, days, bookings);

  // 3. Reviews go in before new material, which is planned around them (rule 12).
  const reviews = placeReviews(input, days, kept, bookings);

  // 4. The rest of the work: a paced run, then one without the pace for
  // whatever is still left (rule 15).
  const paced = placeWork(tasks, days, bookings, true);
  const unpaced = placeWork(tasks, days, bookings, false);

  // 5. Whatever is left now didn't fit.
  const outOfTime = tasks
    .filter((task) => task.remaining > 0)
    .map((task): UnplacedWork => ({
      target: task.target,
      minutes: task.remaining,
      reason: 'out-of-time',
    }));

  // Kept and new sessions together, in time order ("HH:MM" sorts as text).
  return {
    sessions: [...kept, ...reviews, ...paced, ...unpaced].sort(byTime),
    unplaced: [...undated, ...outOfTime],
  };
}
