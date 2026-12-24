// The week page, used through its real address (/week?week=…), with "today"
// fixed to Tuesday 8 December 2026 so the tests don't depend on the clock.
import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AvailabilityStore } from '../../availability/availability-store';
import { Course } from '../../core/models';
import { REVIEW_DAYS } from '../plan-store';
import { TODAY } from '../../core/today';
import { CourseStore } from '../../courses/course-store';
import { ProjectStore } from '../../projects/project-store';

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

  it('names the work that does not fit', async () => {
    withPlan('2026-12-09'); // one free hour before the exam, used by the topic
    TestBed.inject(ProjectStore).add({
      courseId: 'ds',
      title: 'Web app',
      deadline: '2026-12-15',
      estimatedHours: 3,
      status: 'not-started',
    });
    await open('/week');

    expect(text()).toContain("3 hours of work didn't fit before its exam or deadline.");
    expect([...page().querySelectorAll('.note li')].map((li) => li.textContent?.trim())).toEqual([
      'CSCI-3401 · Web app: 3 hours',
    ]);
  });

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
    expect(names).toEqual(['Pin: CSCI-3401 basics, 18:00', 'Move: CSCI-3401 basics, 18:00']);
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
    expect(text()).toContain('Pinned "CSCI-3401 basics" to Tuesday 15 December at 18:00.');
    expect(localStorage.getItem('cramless.v1.plan')).toContain('"pinned":true');

    button('Pin: CSCI-3401 basics, 18:00').click();
    await harness.fixture.whenStable();

    expect(button('Pin: CSCI-3401 basics, 18:00').getAttribute('aria-pressed')).toBe('false');
    expect(text()).toContain('Unpinned "CSCI-3401 basics".');
  });

  describe('moving a session', () => {
    beforeEach(async () => {
      withPlan();
      TestBed.inject(AvailabilityStore).addBlock({ weekday: 'thu', start: '16:00', end: '17:00' });
      await open('/week');
      document.body.append(harness.fixture.nativeElement as HTMLElement); // so focus can be checked
    });
    afterEach(() => (harness.fixture.nativeElement as HTMLElement).remove());

    function status(): string {
      return page().querySelector('[role="status"]')?.textContent ?? '';
    }

    /** What the CDK reports when a card is let go over a day. jsdom has no layout to really drag. */
    async function dropOn(date: string, from = '2026-12-08'): Promise<void> {
      const lists = harness.fixture.debugElement.queryAll(By.directive(CdkDropList));
      const list = (day: string) =>
        lists[['07', '08', '09', '10', '11', '12', '13'].indexOf(day.slice(8))];
      list(date).triggerEventHandler('cdkDropListDropped', {
        container: list(date).injector.get(CdkDropList),
        previousContainer: list(from).injector.get(CdkDropList),
        item: list(from).query(By.directive(CdkDrag)).injector.get(CdkDrag),
      });
      await harness.fixture.whenStable();
    }

    it('moves a dragged session to the day it was dropped on, and undoes it', async () => {
      const before = page().querySelector('app-week-grid')?.textContent;

      await dropOn('2026-12-10');

      expect(day('Tuesday').textContent).toContain('Nothing planned');
      expect(day('Thursday').textContent).toContain('Pinned');
      expect(status()).toBe(
        'Moved "CSCI-3401 basics" to Thursday 10 December at 16:30 and pinned it there. Nothing else moved.',
      );
      expect(document.activeElement?.getAttribute('role')).toBe('status');

      [...page().querySelectorAll('button')]
        .find((b) => b.textContent?.trim() === 'Undo move')
        ?.click();
      await harness.fixture.whenStable();

      expect(page().querySelector('app-week-grid')?.textContent).toBe(before);
      expect(status()).toBe('Took the move back.');
    });

    it('says why a session stays when the day has no room', async () => {
      const before = page().querySelector('app-week-grid')?.textContent;

      await dropOn('2026-12-09');

      expect(page().querySelector('app-week-grid')?.textContent).toBe(before);
      expect(status()).toContain("can't move to Wednesday 9 December: there's no room for it");
      await dropOn('2026-12-07');
      expect(status()).toContain('that day is over.');
    });

    it('does nothing when it is dropped back on its own day', async () => {
      await dropOn('2026-12-08');

      expect(status()).toBe('');
      expect(localStorage.getItem('cramless.v1.plan')).toBeNull();
    });

    it('moves without dragging: Move, choose a day, Move', async () => {
      button('Move: CSCI-3401 basics, 18:00').click();
      await harness.fixture.whenStable();

      const select = page().querySelector('select') as HTMLSelectElement;
      expect(document.activeElement).toBe(select);
      expect(page().querySelector(`label[for="${select.id}"]`)?.textContent).toBe('Move to');
      // Next Tuesday is on the list too, though it isn't in this week.
      expect([...select.options].map((o) => o.value)).toEqual([
        '',
        '2026-12-10',
        '2026-12-15',
        '2026-12-17',
      ]);
      const submit = page().querySelector<HTMLButtonElement>('form button[type="submit"]');
      expect(submit?.disabled).toBe(true);

      select.value = '2026-12-15';
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await harness.fixture.whenStable();
      submit?.click();
      await harness.fixture.whenStable();

      expect(status()).toContain('to Tuesday 15 December at 18:00');
      expect(day('Tuesday').textContent).toContain('Nothing planned');
    });

    it('closes the form after moving, also when another session takes the free slot', async () => {
      const busy = course('ds', 'CSCI-3401', '2026-12-21');
      busy.topics[0].estimatedHours = 10; // more work than free time, so no slot stays empty
      TestBed.inject(CourseStore).replaceAll([busy]);
      await harness.fixture.whenStable();
      button('Move: CSCI-3401 basics, 18:00').click();
      await harness.fixture.whenStable();

      const select = page().querySelector('select') as HTMLSelectElement;
      select.value = '2026-12-10';
      select.dispatchEvent(new Event('input', { bubbles: true }));
      await harness.fixture.whenStable();
      page().querySelector<HTMLButtonElement>('form button[type="submit"]')?.click();
      await harness.fixture.whenStable();

      expect(status()).toContain('to Thursday 10 December');
      expect(day('Tuesday').textContent).toContain('18:00');
      expect(page().querySelector('app-move-form')).toBeNull();
    });

    it('closes the form with Cancel and keeps focus on the session', async () => {
      button('Move: CSCI-3401 basics, 18:00').click();
      await harness.fixture.whenStable();
      [...page().querySelectorAll('button')]
        .find((b) => b.textContent?.trim() === 'Cancel')
        ?.click();
      await harness.fixture.whenStable();

      expect(page().querySelector('app-move-form')).toBeNull();
      expect(document.activeElement?.tagName).toBe('ARTICLE');
    });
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
