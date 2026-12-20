// PlanStore with the real stores and storage, "today" fixed to Tuesday 8 December.
import { TestBed } from '@angular/core/testing';
import { AvailabilityStore } from '../availability/availability-store';
import { Course } from '../core/models';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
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
    return store
      .plan()
      .sessions.map((s) => `${s.date} ${s.start} ${s.minutes} ${s.status}`);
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
      'Pinned "Ciphers" to 2026-12-15 at 18:00.',
    );
    expect(store.plan().sessions.map((s) => s.pinned)).toEqual([false, true]);
    expect(reload().plan().sessions.map((s) => s.pinned)).toEqual([false, true]);

    const again = TestBed.inject(PlanStore);
    expect(again.togglePinAndDescribe('2026-12-15-18:00')).toBe(
      'Unpinned "Ciphers". It may move when the plan changes.',
    );
    expect(again.plan().sessions.every((s) => !s.pinned)).toBe(true);
    expect(again.togglePinAndDescribe('no-such-session')).toBeNull();
  });

  it('keeps to the daily limit from the availability page', () => {
    const store = withData();
    TestBed.inject(AvailabilityStore).setDailyLimit(0.5);

    expect(lines(store)).toEqual(['2026-12-08 18:00 30 planned', '2026-12-15 18:00 30 planned']);
    expect(store.unplaced().outOfTimeHours).toBe(1);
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
  });
});
