// The grades page with made-up courses and scores.
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Course, GradeComponent } from '../core/models';
import { CourseStore } from '../courses/course-store';

function course(id: string, ects: number, parts: GradeComponent[]): Course {
  return {
    id,
    code: id.toUpperCase(),
    name: `Course ${id}`,
    ects,
    hoursPerDay: 2,
    exam: null,
    topics: [],
    gradeComponents: parts,
    assessment: { knowledge: 3, difficulty: 3 },
  };
}

const all = (score: number | null): GradeComponent[] => [
  { id: 'all', name: 'All', weight: 100, score },
];

describe('GradesPage', () => {
  let harness: RouterTestingHarness;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
  });

  async function open(courses: Course[]): Promise<void> {
    TestBed.inject(CourseStore).replaceAll(courses);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/grades');
  }

  function text(): string {
    return (harness.routeNativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  }

  /** The cells of the table row with this heading. */
  function row(heading: string): string[] {
    const rows = [...(harness.routeNativeElement as HTMLElement).querySelectorAll('table tr')];
    const found = rows.find((tr) => tr.querySelector('th')?.textContent?.includes(heading));
    return [...(found?.querySelectorAll('td') ?? [])].map((td) => td.textContent?.trim() ?? '');
  }

  /** Picks a radio button by its value. */
  function choose(value: string): void {
    const page = harness.routeNativeElement as HTMLElement;
    page.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)?.click();
  }

  async function ask(target: string): Promise<void> {
    const page = harness.routeNativeElement as HTMLElement;
    const input = page.querySelector<HTMLInputElement>('#target-gpa');
    if (input) {
      input.value = target;
      input.dispatchEvent(new Event('input'));
    }
    page.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();
  }

  it('sends the user to add courses when there are none', async () => {
    await open([]);

    expect(text()).toContain('No courses yet.');
  });

  it('lists each grade, and the GPA of the finished courses in both modes', async () => {
    await open([course('a', 6, all(97)), course('b', 2, all(84)), course('c', 6, all(null))]);

    // ECTS, status, percent, letter, grade, GPA, quality points.
    expect(row('Course a')).toEqual(['6', 'Final', '97%', 'A', '10', '4.00', '24.00']);
    expect(row('Course b')).toEqual(['2', 'Final', '84%', 'B', '9', '3.00', '6.00']);
    expect(row('Finished courses')).toEqual(['8', '', '3.50', '30.00']);
    expect(text()).toContain('Nothing graded yet');
    // (4 + 3) / 2 = 3.50; (24 + 6) / 8 = 3.75.
    expect(text()).toContain('3.50 as my.uacs shows it');
    expect(text()).toContain('3.75 weighted by credits');
  });

  it('says there is no GPA before any course is finished', async () => {
    await open([course('a', 6, all(null))]);

    expect(text()).toContain("No course has all its grades yet, so there's no GPA.");
  });

  it('plans the unfinished courses for a target GPA', async () => {
    await open([course('a', 6, all(97)), course('b', 6, all(null)), course('c', 6, [])]);

    await ask('3.5');

    // The usual grade is an A here, so nothing has to go up.
    expect(text()).toContain('You can reach 3.5 without a makeup exam.');
    expect(text()).toContain('Course b aim for A (nothing graded yet)');
  });

  it('suggests makeup exams only for the chosen season', async () => {
    const fall = { ...course('a', 6, all(61)), semester: 1 };
    const spring = { ...course('b', 6, all(61)), semester: 2 };
    await open([fall, spring, course('c', 6, all(61))]);

    choose('fall');
    await ask('1.2');

    // D– (0.67) three times is 2.01; 1.2 × 3 = 3.6 needs 1.59 more, so 0.67 → 2.33.
    expect(text()).toContain('You can reach 1.2 with 1 makeup exam.');
    expect(text()).toContain('Course a from D– to C+ (77% or more) Hard');
    expect(text()).not.toContain('Course b from');
    expect(text()).toContain('Finished courses without a semester: 1.');

    choose('none');
    await ask('1.2');
    expect(text()).toContain('1.2 is out of reach for now.');
    expect(text()).toContain('The most you can realistically get is 0.67.');
  });

  it('uses credit weighting when chosen', async () => {
    await open([course('a', 2, all(0)), course('b', 6, all(null))]);

    await ask('3');
    expect(text()).toContain('3 is out of reach for now.');

    choose('credit-weighted');
    await ask('3');
    expect(text()).toContain('Course b aim for A');
    expect(text()).toContain('You can reach 3 without a makeup exam.');
  });

  it('refuses a target above 4', async () => {
    await open([course('a', 6, all(null))]);

    await ask('5');

    expect(text()).toContain('Enter a GPA from 0 to 4, like 3.5.');
  });
});
