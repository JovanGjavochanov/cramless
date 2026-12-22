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

  async function ask(target: string, weighted = false): Promise<void> {
    const page = harness.routeNativeElement as HTMLElement;
    const input = page.querySelector<HTMLInputElement>('#target-gpa');
    if (input) {
      input.value = target;
      input.dispatchEvent(new Event('input'));
    }
    if (weighted) {
      page.querySelectorAll<HTMLInputElement>('input[name="mode"]')[1].click();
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

  it('works out the letter needed in every unfinished course for a target GPA', async () => {
    await open([course('a', 6, all(97)), course('b', 6, all(null)), course('c', 6, [])]);

    await ask('3.5');

    // (4 + 2x) / 3 ≥ 3.5 → x ≥ 3.25 → B+.
    expect(text()).toContain(
      'Get at least a B+ in every unfinished course (2) for a GPA of 3.5 or more.',
    );
    expect(text()).toContain('B: 100% of the grade still to come');
  });

  it('uses credit weighting when chosen', async () => {
    await open([course('a', 2, all(0)), course('b', 6, all(null))]);

    await ask('3');
    expect(text()).toContain('3 is out of reach');

    await ask('3', true);
    expect(text()).toContain('Get at least an A in every unfinished course (1)');
  });

  it('refuses a target above 4', async () => {
    await open([course('a', 6, all(null))]);

    await ask('5');

    expect(text()).toContain('Enter a GPA from 0 to 4, like 3.5.');
  });
});
