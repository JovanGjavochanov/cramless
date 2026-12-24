// The Today page, used through its real address (/), with "today" fixed to
// Tuesday 8 December 2026 so the tests don't depend on the clock.
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TimetableStore } from '../timetable/timetable-store';
import { routes } from '../app.routes';
import { AvailabilityStore } from '../availability/availability-store';
import { Course } from '../core/models';
import { REVIEW_DAYS } from '../plan/plan-store';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
import { ProjectStore } from '../projects/project-store';

function course(id: string, code: string, exam: string | null, hours = 1): Course {
  return {
    id,
    code,
    name: `Course ${code}`,
    ects: 6,
    hoursPerDay: 2,
    exam: exam === null ? null : { date: exam, start: '09:00' },
    topics: [
      { id: `${id}-t1`, title: `${code} basics`, estimatedHours: hours, status: 'not-started' },
    ],
    gradeComponents: [],
    assessment: { knowledge: 3, difficulty: 3 },
  };
}

describe('TodayPage', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: TODAY, useValue: '2026-12-08' },
        { provide: REVIEW_DAYS, useValue: 0 }, // reviews are tested in plan-store.spec
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  function page(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function text(): string {
    return page().textContent?.replace(/\s+/g, ' ') ?? '';
  }

  function section(heading: string): string {
    const found = [...page().querySelectorAll('section')].find((s) =>
      s.querySelector('h2')?.textContent?.includes(heading),
    );
    if (!found) {
      throw new Error(`no section "${heading}"`);
    }
    return found.textContent?.replace(/\s+/g, ' ') ?? '';
  }

  /** Free Tuesday evenings, 18:00–19:00, so today (a Tuesday) has a session. */
  function freeTuesdays(): void {
    TestBed.inject(AvailabilityStore).addBlock({ weekday: 'tue', start: '18:00', end: '19:00' });
  }

  it('shows the date and sends a first-time user to the Courses page', async () => {
    await harness.navigateByUrl('/');

    expect(page().querySelector('h1')?.textContent).toBe('Today');
    expect(text()).toContain('Tuesday 8 December 2026');
    expect(text()).toContain('Welcome to Cramless');
    expect(page().querySelector('a[href="/courses"]')).not.toBeNull();
    expect(page().querySelectorAll('section').length).toBe(0);
  });

  it('counts down to the earliest exam', async () => {
    TestBed.inject(CourseStore).replaceAll([
      course('ip', 'CSCI-3701', '2027-01-20'),
      course('ds', 'CSCI-3401', '2026-12-21'),
    ]);
    freeTuesdays();
    await harness.navigateByUrl('/');

    expect(section('Next exam')).toContain('CSCI-3401 Course CSCI-3401 in 13 days');
    expect(section('Next exam')).toContain('Monday 21 December at 09:00.');
    expect(page().querySelector('a[href="/courses/ds"]')).not.toBeNull();
  });

  it('says when there are no exam dates yet', async () => {
    TestBed.inject(CourseStore).replaceAll([course('ds', 'CSCI-3401', null)]);
    freeTuesdays();
    await harness.navigateByUrl('/');

    expect(section('Next exam')).toContain('No exam dates yet.');
  });

  it("lists today's sessions and marks one done", async () => {
    TestBed.inject(CourseStore).replaceAll([course('ds', 'CSCI-3401', '2026-12-21')]);
    freeTuesdays();
    await harness.navigateByUrl('/');

    expect(section("Today's sessions")).toContain('0 of 1 done.');
    expect(section("Today's sessions")).toContain('18:00–18:30');
    expect(section("Today's sessions")).toContain('CSCI-3401 basics');

    page()
      .querySelector<HTMLButtonElement>('button[aria-label="Done: CSCI-3401 basics, 18:00"]')!
      .click();
    await harness.fixture.whenStable();

    expect(section("Today's sessions")).toContain('1 of 1 done.');
    expect(section("Today's sessions")).toContain('✓ Done');
    expect(page().querySelector('[role="status"]')?.textContent).toContain(
      'Marked "CSCI-3401 basics" as done.',
    );
  });

  it('says when nothing is planned today', async () => {
    TestBed.inject(CourseStore).replaceAll([course('ds', 'CSCI-3401', '2026-12-21')]);
    TestBed.inject(AvailabilityStore).addBlock({ weekday: 'wed', start: '18:00', end: '19:00' });
    await harness.navigateByUrl('/');

    expect(section("Today's sessions")).toContain('Nothing is planned for today.');
  });

  it('asks for free time when there is none', async () => {
    TestBed.inject(CourseStore).replaceAll([course('ds', 'CSCI-3401', '2026-12-21')]);
    await harness.navigateByUrl('/');

    expect(section("Today's sessions")).toContain("You haven't said when you can study.");
  });

  it("lists the red courses with readiness's reason, and only those", async () => {
    TestBed.inject(CourseStore).replaceAll([
      // Ten hours, but only two Tuesday hours before the exam: eight don't fit.
      course('ds', 'CSCI-3401', '2026-12-21', 10),
      course('ip', 'CSCI-3701', '2027-01-20', 1),
    ]);
    freeTuesdays();
    await harness.navigateByUrl('/');

    const atRisk = section('At risk');
    expect(atRisk).toContain('CSCI-3401Course CSCI-3401');
    expect(atRisk).toContain("8 hours of work don't fit before the exam.");
    expect(atRisk).not.toContain('CSCI-3701');
  });

  it('charts the hours per course, and updates them when a session is done', async () => {
    TestBed.inject(CourseStore).replaceAll([
      course('ds', 'CSCI-3401', '2026-12-21', 2),
      course('ip', 'CSCI-3701', null, 1),
    ]);
    freeTuesdays();
    await harness.navigateByUrl('/');
    const chart = () =>
      [...page().querySelectorAll('app-progress-chart .bars li')].map((li) => ({
        text: li.querySelector('.numbers')?.textContent,
        widths: [...li.querySelectorAll<HTMLElement>('.bar span')].map((s) => s.style.width),
      }));

    expect(chart()).toEqual([
      { text: '2 hours planned', widths: ['100%'] },
      { text: '1 hour without a place', widths: ['50%'] }, // the same scale for both
    ]);

    page().querySelector<HTMLButtonElement>('button[aria-label^="Done:"]')?.click();
    await harness.fixture.whenStable();

    expect(chart()[0]).toEqual({ text: '1 hour done, 1 hour planned', widths: ['50%', '50%'] });
    expect(section('Hours per course')).toContain('50% done');
  });

  it("lists only today's classes", async () => {
    TestBed.inject(CourseStore).replaceAll([course('ds', 'CSCI-3401', '2026-12-21')]);
    const time = { courseId: 'ds', kind: 'lecture', end: '18:00' } as const;
    TestBed.inject(TimetableStore).replaceAll([
      { ...time, weekday: 'tue', start: '16:00' },
      { ...time, weekday: 'fri', start: '17:00' },
    ]);
    await harness.navigateByUrl('/');

    expect(section('Classes today')).toContain('16:00–18:00');
    expect(section('Classes today')).not.toContain('17:00');
  });

  it('says when nothing is at risk', async () => {
    TestBed.inject(CourseStore).replaceAll([course('ds', 'CSCI-3401', '2026-12-21')]);
    freeTuesdays();
    await harness.navigateByUrl('/');

    expect(section('At risk')).toContain('No course or project is at risk.');
  });

  it('lists a project that does not fit and an overdue one, beside a course on track', async () => {
    TestBed.inject(CourseStore).replaceAll([course('ip', 'CSCI-3701', '2027-01-20')]);
    const work = { courseId: 'ip', status: 'learning' } as const;
    TestBed.inject(ProjectStore).replaceAll([
      // One free Tuesday hour before the 15th, so two of the three hours don't fit.
      { ...work, id: 'p1', title: 'Web app', deadline: '2026-12-15', estimatedHours: 3 },
      { ...work, id: 'p2', title: 'Essay', deadline: '2026-12-04', estimatedHours: 2 },
    ]);
    freeTuesdays();
    await harness.navigateByUrl('/');

    const atRisk = section('At risk');
    expect(atRisk).toMatch(/At risk ?2/);
    expect(atRisk).toContain('CSCI-3701 · Project');
    expect(atRisk).toMatch(/Web app ?2 hours of work don't fit before the deadline\./);
    expect(atRisk).toMatch(/Essay ?Overdue: it was due Friday 4 December\./);
    expect(atRisk).not.toContain('Course CSCI-3701');
    expect(page().querySelector('[aria-labelledby="risk-heading"] a')?.getAttribute('href')).toBe(
      '/courses/ip',
    );
  });
});
