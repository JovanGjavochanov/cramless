// The week page, used through its real address (/week?week=…), with "today"
// fixed to Tuesday 8 December 2026 so the tests don't depend on the clock.
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AvailabilityStore } from '../../availability/availability-store';
import { Course } from '../../core/models';
import { REVIEW_DAYS } from '../plan-store';
import { TODAY } from '../../core/today';
import { CourseStore } from '../../courses/course-store';

function course(id: string, code: string, exam: string | null): Course {
  return {
    id,
    code,
    name: `Course ${code}`,
    ects: 6,
    hoursPerDay: 2,
    exam: exam === null ? null : { date: exam, start: '09:00' },
    topics: [{ id: `${id}-t1`, title: `${code} basics`, estimatedHours: 1, status: 'not-started' }],
    gradeComponents: [],
    assessment: { knowledge: 3, difficulty: 3 },
  };
}

describe('WeekPage', () => {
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
    // One harness per test (Angular allows no more); open() only navigates.
    harness = await RouterTestingHarness.create();
  });

  async function open(url: string): Promise<void> {
    await harness.navigateByUrl(url);
  }

  /** A course with a 1-hour topic and its exam on Monday 21st, and a free Tuesday evening. */
  function withPlan(exam: string | null = '2026-12-21'): void {
    TestBed.inject(CourseStore).replaceAll([course('ds', 'CSCI-3401', exam)]);
    TestBed.inject(AvailabilityStore).addBlock({ weekday: 'tue', start: '18:00', end: '19:00' });
  }

  function page(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function text(): string {
    return page().textContent?.replace(/\s+/g, ' ') ?? '';
  }

  function link(name: string): HTMLAnchorElement {
    const found = [...page().querySelectorAll('a')].find((a) => a.textContent?.includes(name));
    if (!found) {
      throw new Error(`no link "${name}"`);
    }
    return found;
  }

  function day(heading: string): HTMLElement {
    const found = [...page().querySelectorAll('section')].find((s) =>
      s.querySelector('h2')?.textContent?.includes(heading),
    );
    if (!found) {
      throw new Error(`no day "${heading}"`);
    }
    return found;
  }

  it('shows this week, Monday to Sunday, with today marked', async () => {
    withPlan();
    await open('/week');

    expect(page().querySelector('h1')?.textContent).toContain('Week of 7 December');
    expect(page().querySelectorAll('app-week-grid h2').length).toBe(7);
    const today = page().querySelector('[aria-current="date"]');
    expect(today?.textContent).toContain('Tuesday');
  });

  it('puts each session in its day, with its time, topic and course', async () => {
    withPlan();
    await open('/week');

    // One hour of work, two Tuesdays before the exam: the pace gives 30 minutes each.
    const tuesday = day('Tuesday').textContent?.replace(/\s+/g, ' ');
    expect(tuesday).toContain('18:00–18:30');
    expect(tuesday).toContain('CSCI-3401 basics');
    expect(tuesday).toContain('Topic');
    expect(tuesday).toContain('CSCI-3401 · 30 min');
    expect(day('Wednesday').textContent).toContain('Nothing planned');
    expect(day('Monday').textContent).toContain('Past');
    expect(text()).toContain('0.5 hours planned this week.');
  });

  it('opens the week in ?week= and links to the weeks around it', async () => {
    withPlan();
    await open('/week?week=2026-12-14');

    expect(page().querySelector('h1')?.textContent).toContain('Week of 14 December');
    expect(day('Tuesday').textContent).toContain('18:00–18:30');
    expect(link('Previous week').getAttribute('href')).toBe('/week?week=2026-12-07');
    expect(link('Next week').getAttribute('href')).toBe('/week?week=2026-12-21');
    expect(link('This week').getAttribute('href')).toBe('/week');
  });

  it('moves to the next week when the link is followed', async () => {
    withPlan();
    await open('/week');

    link('Next week').click();
    await harness.fixture.whenStable();

    expect(page().querySelector('h1')?.textContent).toContain('Week of 14 December');
  });

  it('shows this week when ?week= is not a real date', async () => {
    withPlan();
    await open('/week?week=2026-02-30');

    expect(page().querySelector('h1')?.textContent).toContain('Week of 7 December');
    expect(() => link('This week')).toThrow(); // already on this week
  });

  it('says the plan starts today for a week before today', async () => {
    withPlan();
    await open('/week?week=2026-11-30');

    expect(text()).toContain(
      "The plan starts today, Tuesday 8 Dec. Earlier weeks aren't kept yet.",
    );
  });

  it('lists the courses that are not planned because they have no exam date', async () => {
    withPlan(null);
    await open('/week');

    expect(text()).toContain(
      "Not planned yet, because there's no exam date: CSCI-3401 (1 hour of work)",
    );
    expect(text()).toContain('Nothing is planned this week.');
  });

  function button(name: string): HTMLButtonElement {
    const found = page().querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
    if (!found) {
      throw new Error(`no button "${name}"`);
    }
    return found;
  }

  it('marks a session done, says so, and keeps focus on the session', async () => {
    withPlan();
    await open('/week');
    document.body.append(harness.fixture.nativeElement as HTMLElement); // so focus can be checked

    button('Done: CSCI-3401 basics, 18:00').click();
    await harness.fixture.whenStable();

    expect(day('Tuesday').textContent).toContain('✓ Done');
    expect(page().querySelector('[role="status"]')?.textContent).toContain(
      'Marked "CSCI-3401 basics" as done.',
    );
    expect(document.activeElement?.tagName).toBe('ARTICLE');
    expect(localStorage.getItem('cramless.v1.plan')).toContain('"status":"done"');
    (harness.fixture.nativeElement as HTMLElement).remove();
  });

  it('takes a mark back with Undo, and brings the buttons back', async () => {
    withPlan();
    await open('/week');
    const before = day('Tuesday').textContent;
    const press = async (name: string) => {
      const button = [...page().querySelectorAll('button')].find(
        (b) => b.getAttribute('aria-label') === name,
      );
      button?.click();
      await harness.fixture.whenStable();
    };

    await press('Missed: CSCI-3401 basics, 18:00');
    expect(day('Tuesday').textContent).toContain('✗ Missed');
    await press('Undo: CSCI-3401 basics, 18:00');

    expect(day('Tuesday').textContent).toBe(before);
    expect(text()).toContain('Took the mark off "CSCI-3401 basics".');
  });

  it('downloads the plan as a calendar file', async () => {
    withPlan();
    await open('/week');
    const createUrl = vi.fn((_blob: Blob) => 'blob:plan');
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    [...page().querySelectorAll('button')].find((b) => b.textContent?.includes('.ics'))?.click();
    await harness.fixture.whenStable();

    expect(text()).toContain('Downloaded cramless-plan-2026-12-08.ics.');
    expect(await createUrl.mock.calls[0][0].text()).toContain('SUMMARY:Exam: Course CSCI-3401');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('plans a missed session again without moving the next week', async () => {
    withPlan();
    await open('/week?week=2026-12-14');
    const nextWeekBefore = day('Tuesday').textContent;
    await open('/week');

    button('Missed: CSCI-3401 basics, 18:00').click();
    await harness.fixture.whenStable();

    // The missed half hour goes into today's free time after it.
    const tuesday = day('Tuesday').textContent?.replace(/\s+/g, ' ');
    expect(tuesday).toContain('18:00–18:30');
    expect(tuesday).toContain('✗ Missed');
    expect(tuesday).toContain('18:30–19:00');
    expect(text()).toContain("It's planned again in your free time; nothing else moved.");
    await open('/week?week=2026-12-14');
    expect(day('Tuesday').textContent).toBe(nextWeekBefore);
  });

  it('only offers to mark sessions from today back', async () => {
    withPlan();
    await open('/week?week=2026-12-14');

    expect(day('Tuesday').textContent).toContain('18:00–18:30');
    const names = [...page().querySelectorAll('app-week-grid button')].map((b) =>
      b.getAttribute('aria-label'),
    );
    expect(names).toEqual(['Pin: CSCI-3401 basics, 18:00']);
  });

  it('pins a session as a toggle, says so, and saves it', async () => {
    withPlan();
    await open('/week?week=2026-12-14');
    const pin = button('Pin: CSCI-3401 basics, 18:00');
    expect(pin.getAttribute('aria-pressed')).toBe('false');

    pin.click();
    await harness.fixture.whenStable();

    expect(button('Pin: CSCI-3401 basics, 18:00').getAttribute('aria-pressed')).toBe('true');
    expect(day('Tuesday').textContent).toContain('Pinned');
    expect(text()).toContain('Pinned "CSCI-3401 basics" to 2026-12-15 at 18:00.');
    expect(localStorage.getItem('cramless.v1.plan')).toContain('"pinned":true');

    button('Pin: CSCI-3401 basics, 18:00').click();
    await harness.fixture.whenStable();

    expect(button('Pin: CSCI-3401 basics, 18:00').getAttribute('aria-pressed')).toBe('false');
    expect(text()).toContain('Unpinned "CSCI-3401 basics".');
  });

  it('sends the user to add courses when there are none', async () => {
    await open('/week');

    expect(text()).toContain("There's nothing to plan yet.");
    expect(link('Add your courses').getAttribute('href')).toBe('/courses');
  });

  it('sends the user to add free time when there is none', async () => {
    TestBed.inject(CourseStore).replaceAll([course('ds', 'CSCI-3401', '2026-12-21')]);
    await open('/week');

    expect(text()).toContain("You haven't said when you can study.");
    expect(link('Add your free time').getAttribute('href')).toBe('/availability');
  });
});
