import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import presetFile from '../../../../public/presets/uacs-cs-sem5.json';
import { Course } from '../../core/models';
import { TODAY } from '../../core/today';
import { parsePreset } from '../../data/parse-preset';
import { CourseStore } from '../course-store';
import { CourseListPage } from './course-list-page';

function presetCourses(): Course[] {
  const result = parsePreset(presetFile);
  if (!result.ok) {
    throw new Error(result.errors.join('\n'));
  }
  return result.value.courses;
}

describe('CourseListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // Fixed: the exam below is on December 21st, and a past exam isn't at risk any more.
        { provide: TODAY, useValue: '2026-12-08' },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // tick(), not whenStable(): the onboarding panel's request stays open (nobody
  // answers it here), and whenStable would wait for it forever.
  function render(): HTMLElement {
    const fixture = TestBed.createComponent(CourseListPage);
    TestBed.tick();
    return fixture.nativeElement as HTMLElement;
  }

  it('offers the preset when there are no courses', () => {
    const el = render();

    expect(el.textContent).toContain("You don't have any courses yet.");
    expect(el.querySelector('app-onboarding-panel')).not.toBeNull();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows a card with a link for every course', () => {
    localStorage.setItem('cramless.v1.courses', JSON.stringify(presetCourses()));

    const el = render();
    const links = [...el.querySelectorAll('app-course-card a')].map((a) => a.getAttribute('href'));

    expect(links).toHaveLength(5);
    expect(links).toContain('/courses/csci-3511');
    expect(el.querySelector('app-onboarding-panel')).toBeNull();
  });

  it("shows each course's readiness, from the same plan as the week", () => {
    // One course gets an exam date; with no free time saved, none of its work fits.
    const courses = presetCourses().map((c) =>
      c.id === 'csci-3401' ? { ...c, exam: { date: '2026-12-21', start: '09:00' } } : c,
    );
    localStorage.setItem('cramless.v1.courses', JSON.stringify(courses));

    const el = render();
    const lines = [...el.querySelectorAll('app-course-card')].map((card) => ({
      code: card.querySelector('h2')?.textContent ?? '',
      readiness: card.querySelector('.readiness')?.textContent?.trim() ?? '',
    }));

    const atRisk = lines.filter((l) => l.readiness.startsWith('At risk.'));
    expect(atRisk).toHaveLength(1);
    expect(atRisk[0].code).toContain('CSCI-3401');
    expect(atRisk[0].readiness).toContain("of work don't fit before the exam.");
    expect(lines.filter((l) => l.readiness.includes('No exam date yet'))).toHaveLength(4);
  });

  it('explains when the saved courses are corrupt, and still offers the preset', () => {
    localStorage.setItem('cramless.v1.courses', '{ not json');

    const el = render();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'the saved data is not valid JSON',
    );
    expect(el.querySelector('app-onboarding-panel')).not.toBeNull();
  });

  it('explains when the saved projects are corrupt', () => {
    localStorage.setItem('cramless.v1.courses', JSON.stringify(presetCourses()));
    localStorage.setItem('cramless.v1.projects', '{ not json');

    const el = render();

    const alert = el.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain("Your saved projects couldn't be read");
    expect(alert).toContain('the saved data is not valid JSON');
  });

  it('warns when a change could not be saved, and keeps the change on screen', () => {
    const fixture = TestBed.createComponent(CourseListPage);
    TestBed.tick();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    TestBed.inject(CourseStore).replaceAll(presetCourses());
    TestBed.tick();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      "Your last change couldn't be saved.",
    );
    expect(el.querySelectorAll('app-course-card')).toHaveLength(5);
  });
});
