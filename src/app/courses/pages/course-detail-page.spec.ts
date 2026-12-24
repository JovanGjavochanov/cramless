// The course page's own sections, opened through its real address with
// "today" fixed to Tuesday 8 December 2026.
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AvailabilityStore } from '../../availability/availability-store';
import { Course } from '../../core/models';
import { TODAY } from '../../core/today';
import { PlanStore } from '../../plan/plan-store';
import { ProjectStore } from '../../projects/project-store';
import { CourseStore } from '../course-store';

function course(exam: string | null): Course {
  return {
    id: 'ds',
    code: 'CSCI-3401',
    name: 'Data Security',
    ects: 6,
    hoursPerDay: 2,
    exam: exam === null ? null : { date: exam, start: '09:00' },
    topics: [{ id: 't1', title: 'Ciphers', estimatedHours: 3, status: 'not-started' }],
    gradeComponents: [],
    assessment: { knowledge: 3, difficulty: 3 },
  };
}

describe('CourseDetailPage', () => {
  let harness: RouterTestingHarness;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: TODAY, useValue: '2026-12-08' },
      ],
    });
  });

  async function open(): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/courses/ds');
  }

  function section(title: string): string {
    const heading = [...(harness.routeNativeElement as HTMLElement).querySelectorAll('h2')].find(
      (h) => h.textContent?.trim() === title,
    );
    return heading?.closest('section')?.textContent?.replace(/\s+/g, ' ') ?? '';
  }

  describe('study sessions', () => {
    it('says why nothing is planned when the course has no exam date', async () => {
      TestBed.inject(CourseStore).replaceAll([course(null)]);
      await open();

      expect(section('Study sessions')).toContain(
        'Nothing is planned for this course yet. Add the exam date',
      );
    });

    it('lists what is to come with the reviews, and counts what was done and missed', async () => {
      TestBed.inject(CourseStore).replaceAll([course('2026-12-21')]);
      TestBed.inject(AvailabilityStore).addBlock({ weekday: 'tue', start: '18:00', end: '21:00' });
      const plan = TestBed.inject(PlanStore);
      plan.mark(plan.plan().sessions[0].id, 'done');
      await open();

      const text = section('Study sessions');
      expect(text).toContain('1 done, 0 missed,');
      expect(text).toContain('Review Data Security');
      expect(text).toContain('Ciphers');
      expect(text).toContain('Tue 15 Dec, 18:00–19:00');
    });
  });

  describe('projects', () => {
    it('marks only the unfinished project past its deadline as overdue', async () => {
      TestBed.inject(CourseStore).replaceAll([course('2026-12-21')]);
      const work = { courseId: 'ds', deadline: '2026-12-04', estimatedHours: 2 };
      TestBed.inject(ProjectStore).replaceAll([
        { ...work, id: 'p1', title: 'Late', status: 'learning' },
        { ...work, id: 'p2', title: 'Finished', status: 'confident' },
        { ...work, id: 'p3', title: 'Coming', status: 'learning', deadline: '2026-12-15' },
      ]);
      await open();

      const overdue = [...(harness.routeNativeElement as HTMLElement).querySelectorAll('li')]
        .filter((li) => li.querySelector('.badge.danger')?.textContent === 'Overdue')
        .map((li) => li.querySelector('.title')?.textContent);
      expect(overdue).toEqual(['Late']);
    });
  });

  describe('grading', () => {
    function graded(): Course {
      return {
        ...course('2026-12-21'),
        gradeComponents: [
          { id: 'project', name: 'Project', weight: 40, score: 80 },
          { id: 'midterm', name: 'Midterm', weight: 20, score: null },
          { id: 'final', name: 'Final', weight: 40, score: null },
        ],
      };
    }

    function input(id: string): HTMLInputElement {
      const found = (harness.routeNativeElement as HTMLElement).querySelector<HTMLInputElement>(
        `#${id}`,
      );
      if (!found) {
        throw new Error(`no #${id}`);
      }
      return found;
    }

    async function saveScores(): Promise<void> {
      const button = [
        ...(harness.routeNativeElement as HTMLElement).querySelectorAll('button'),
      ].find((b) => b.textContent?.trim() === 'Save scores');
      button?.click();
      await harness.fixture.whenStable();
    }

    it('shows the course so far and what is needed for the chosen letter', async () => {
      TestBed.inject(CourseStore).replaceAll([graded()]);
      await open();

      const text = section('Grading');
      expect(text).toContain('So far: 80% on the graded 40% (B– if it stays like this)');
      // A– needs 89.5: 32 points so far, 57.5 more of the open 60 → 95.9 on average.
      expect(text).toContain(
        'For an A– you need an average of 95.9 on the 60% still to be graded.',
      );
    });

    it('saves entered scores and gives the final letter when everything is graded', async () => {
      TestBed.inject(CourseStore).replaceAll([graded()]);
      await open();

      input('score-midterm').value = '90';
      input('score-midterm').dispatchEvent(new Event('input'));
      input('score-final').value = '95';
      input('score-final').dispatchEvent(new Event('input'));
      await saveScores();

      expect(
        TestBed.inject(CourseStore)
          .byId('ds')
          ?.gradeComponents.map((p) => p.score),
      ).toEqual([80, 90, 95]);
      // 32 + 18 + 38 = 88 → B+ (9, GPA 3.33).
      expect(section('Grading')).toContain('Final: 88%, a B+ (9, GPA 3.33).');
    });

    it('refuses a score over 100 and focuses it', async () => {
      TestBed.inject(CourseStore).replaceAll([graded()]);
      await open();
      document.body.append(harness.fixture.nativeElement as HTMLElement);

      input('score-final').value = '120';
      input('score-final').dispatchEvent(new Event('input'));
      await saveScores();

      expect(section('Grading')).toContain('Enter a score from 0 to 100, or leave it empty.');
      expect(document.activeElement?.id).toBe('score-final');
      expect(TestBed.inject(CourseStore).byId('ds')?.gradeComponents[2].score).toBeNull();
      (harness.fixture.nativeElement as HTMLElement).remove();
    });
  });
});
