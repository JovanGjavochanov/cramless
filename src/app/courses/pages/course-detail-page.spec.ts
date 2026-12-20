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
});
