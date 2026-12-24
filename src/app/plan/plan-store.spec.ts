// PlanStore with the real stores and storage, "today" fixed to Tuesday 8 December.
import { TestBed } from '@angular/core/testing';
import { AvailabilityStore } from '../availability/availability-store';
import { Course } from '../core/models';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
import { ProjectStore } from '../projects/project-store';
import { PlanStore, REVIEW_DAYS } from './plan-store';

const course: Course = {
  id: 'ds',
  code: 'CSCI-3401',
  name: 'Data Security',
  ects: 6,
  hoursPerDay: 2,
  exam: { date: '2026-12-21', start: '09:00' },
  topics: [{ id: 't1', title: 'Ciphers', estimatedHours: 2, status: 'not-started' }],
  gradeComponents: [],
  assessment: { knowledge: 3, difficulty: 3 },
};

function setUp(): PlanStore {
  TestBed.configureTestingModule({
    providers: [
      { provide: TODAY, useValue: '2026-12-08' },
      { provide: REVIEW_DAYS, useValue: 0 }, // see the review test at the end
    ],
  });
  return TestBed.inject(PlanStore);
}

/** A fresh app on the same storage, like reloading the page. */
function reload(): PlanStore {
  TestBed.resetTestingModule();
  return setUp();
}

describe('PlanStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function withData(): PlanStore {
    const store = setUp();
    TestBed.inject(CourseStore).replaceAll([course]);
    TestBed.inject(AvailabilityStore).addBlock({ weekday: 'tue', start: '18:00', end: '20:00' });
    return store;
  }

  /** "2026-12-08 18:00 60 planned": one line per session. */
  function lines(store: PlanStore): string[] {
    return store.plan().sessions.map((s) => `${s.date} ${s.start} ${s.minutes} ${s.status}`);
  }

  it('saves nothing until a session is marked', () => {
    withData();

    expect(localStorage.getItem('cramless.v1.plan')).toBeNull();
  });

  it('plans a missed session again and keeps the others where they were', () => {
    const store = withData();
    // 2 hours over the 2 Tuesdays before the exam: one hour each.
    expect(lines(store)).toEqual(['2026-12-08 18:00 60 planned', '2026-12-15 18:00 60 planned']);

    store.mark('2026-12-08-18:00', 'missed');

    // The missed hour is paced over the 2 study days left (today included), in
    // the free time after the sessions that were already there.
    expect(lines(store)).toEqual([
      '2026-12-08 18:00 60 missed',
      '2026-12-08 19:00 30 planned',
      '2026-12-15 18:00 60 planned',
      '2026-12-15 19:00 30 planned',
    ]);
  });

  it('remembers the marks after a reload', () => {
    withData().mark('2026-12-08-18:00', 'done');

    const again = reload();

    expect(again.plan().sessions[0].status).toBe('done');
    expect(again.loadProblem).toBe(false);
  });

  it('reports a saved plan that cannot be read, instead of using it', () => {
    localStorage.setItem('cramless.v1.plan', JSON.stringify([{ id: 'x', status: 'later' }]));

    const store = setUp();

    expect(store.loadProblem).toBe(true);
    expect(store.plan().sessions).toEqual([]);
  });

  it('pins and unpins a session, saving the whole plan like a mark', () => {
    const store = withData();

    expect(store.togglePinAndDescribe('2026-12-15-18:00')).toBe(
      'Pinned "Ciphers" to Tuesday 15 December at 18:00.',
    );
    expect(store.plan().sessions.map((s) => s.pinned)).toEqual([false, true]);
    expect(
      reload()
        .plan()
        .sessions.map((s) => s.pinned),
    ).toEqual([false, true]);

    const again = TestBed.inject(PlanStore);
    expect(again.togglePinAndDescribe('2026-12-15-18:00')).toBe(
      'Unpinned "Ciphers". It may move when the plan changes.',
    );
    expect(again.plan().sessions.every((s) => !s.pinned)).toBe(true);
    expect(again.togglePinAndDescribe('no-such-session')).toBeNull();
  });

  it('moves a session, keeps it there after a reload, and can undo the move', () => {
    const store = withData();
    TestBed.inject(AvailabilityStore).addBlock({ weekday: 'wed', start: '18:00', end: '20:00' });
    const before = lines(store);
    expect(store.canUndoMove()).toBe(false);

    const id = store.plan().sessions[0].id;
    const { start } = store.movePlaces(id).filter((p) => p.date === '2026-12-15')[0];
    expect(store.moveAndDescribe(id, '2026-12-15')).toBe(
      `Moved "Ciphers" to Tuesday 15 December at ${start} and pinned it there. Nothing else moved.`,
    );

    const moved = lines(store);
    expect(moved).toHaveLength(before.length);
    expect(moved.filter((line) => line.startsWith('2026-12-08'))).toEqual([]);
    store.undoMove();
    expect(lines(store)).toEqual(before);
    expect(store.canUndoMove()).toBe(false);

    store.moveAndDescribe(id, '2026-12-15');
    expect(lines(reload())).toEqual(moved);
  });

  it('forgets how to undo a move once something else changed the plan', () => {
    const store = withData();
    store.moveAndDescribe('2026-12-08-18:00', '2026-12-15');
    expect(store.canUndoMove()).toBe(true);

    store.togglePin('2026-12-15-18:00');

    expect(store.canUndoMove()).toBe(false);
  });

  it('says why a session cannot move after its exam, and leaves the plan alone', () => {
    const store = withData();

    expect(store.moveAndDescribe('2026-12-08-18:00', '2026-12-22')).toBe(
      '"Ciphers" can\'t move to Tuesday 22 December: it has to be done before its exam or deadline.',
    );
    expect(store.moveAndDescribe('no-such-session', '2026-12-15')).toBeNull();
    expect(localStorage.getItem('cramless.v1.plan')).toBeNull();
  });

  it('takes a mark back, and drops the session planned in its place', () => {
    const store = withData();
    const before = lines(store);
    store.mark('2026-12-08-18:00', 'missed');

    expect(store.markAndDescribe('2026-12-08-18:00', 'planned')).toBe(
      'Took the mark off "Ciphers".',
    );

    expect(lines(store)).toEqual(before);
    expect(lines(reload())).toEqual(before);
  });

  it('takes an older mark off too, without planning the work twice', () => {
    withData().mark('2026-12-08-18:00', 'missed');
    const later = reload(); // the plan before the mark is only remembered until a reload

    later.mark('2026-12-08-18:00', 'planned');

    const { sessions } = later.plan();
    expect(sessions[0]).toMatchObject({ id: '2026-12-08-18:00', status: 'planned' });
    expect(sessions.reduce((sum, s) => sum + s.minutes, 0)).toBe(120);
  });

  it('follows a new busy day after something was marked', () => {
    const store = withData();
    store.mark('2026-12-08-18:00', 'done');

    TestBed.inject(AvailabilityStore).addBusyDay({ date: '2026-12-15' });

    expect(lines(store).filter((l) => l.startsWith('2026-12-15'))).toEqual([]);
  });

  it('gives the sessions still to come and the exam for the calendar file', () => {
    const store = withData();
    store.mark('2026-12-08-18:00', 'done');

    expect(store.upcomingEvents()).toEqual([
      {
        id: 'session-2026-12-15-18:00',
        title: 'Study: Ciphers',
        description: 'CSCI-3401 · Topic',
        date: '2026-12-15',
        start: '18:00',
        end: '19:00',
      },
      {
        id: 'exam-ds',
        title: 'Exam: Data Security',
        description: 'CSCI-3401',
        date: '2026-12-21',
        start: '09:00',
        end: null,
      },
    ]);
  });

  it('keeps to the daily limit from the availability page', () => {
    const store = withData();
    TestBed.inject(AvailabilityStore).setDailyLimit(0.5);

    expect(lines(store)).toEqual(['2026-12-08 18:00 30 planned', '2026-12-15 18:00 30 planned']);
    expect(store.unplaced().outOfTimeHours).toBe(1);
    expect(store.unplaced().outOfTime).toEqual([{ id: 'course-ds', name: 'CSCI-3401', hours: 1 }]);
  });

  it('keeps projects with the same title apart in the work that does not fit', () => {
    const store = setUp(); // no free time, so nothing fits
    TestBed.inject(CourseStore).replaceAll([
      { ...course, topics: [] },
      { ...course, id: 'ip', code: 'CSCI-3701', topics: [] },
    ]);
    const work = { title: 'Project', deadline: '2026-12-20', status: 'not-started' } as const;
    TestBed.inject(ProjectStore).replaceAll([
      { ...work, id: 'p1', courseId: 'ds', estimatedHours: 5 },
      { ...work, id: 'p2', courseId: 'ip', estimatedHours: 4 },
      { ...work, id: 'p3', courseId: 'ip', estimatedHours: 2 }, // the same course too
    ]);

    expect(store.unplaced().outOfTime.map((w) => `${w.name}: ${w.hours}`)).toEqual([
      'CSCI-3401 · Project: 5',
      'CSCI-3701 · Project: 4',
      'CSCI-3701 · Project: 2',
    ]);
  });

  it('plans a review on each of the last 2 study days by default', () => {
    TestBed.configureTestingModule({ providers: [{ provide: TODAY, useValue: '2026-12-08' }] });
    TestBed.inject(CourseStore).replaceAll([course]);
    TestBed.inject(AvailabilityStore).addBlock({ weekday: 'tue', start: '18:00', end: '20:00' });

    const store = TestBed.inject(PlanStore);

    expect(
      store
        .plan()
        .sessions.filter((s) => s.target.kind === 'review')
        .map((s) => `${s.date} ${s.start} ${store.label(s.target).title}`),
    ).toEqual(['2026-12-08 18:00 Review Data Security', '2026-12-15 18:00 Review Data Security']);
    // A missed review isn't planned again, and the message doesn't say it is.
    const review = store.plan().sessions[0];
    expect(store.markAndDescribe(review.id, 'missed')).toContain("Reviews aren't planned again");
  });
});
