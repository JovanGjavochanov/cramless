// The three form pages, used the way a person would: through their real
// address, typing into the inputs and pressing the submit button.
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import presetFile from '../../../../public/presets/uacs-cs-sem5.json';
import { routes } from '../../app.routes';
import { parsePreset } from '../../data/parse-preset';
import { ProjectStore } from '../../projects/project-store';
import { parsePresetOrThrow } from '../../onboarding/onboarding-panel';
import { TimetableStore } from '../../timetable/timetable-store';
import { CourseStore } from '../course-store';

describe('form pages', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
    const preset = parsePreset(presetFile);
    if (!preset.ok) {
      throw new Error(preset.errors.join('\n'));
    }
    TestBed.inject(CourseStore).replaceAll(preset.value.courses);
    TestBed.inject(ProjectStore).replaceAll(preset.value.projects);

    harness = await RouterTestingHarness.create();
    // Attached to the page, so focus can be checked.
    document.body.append(harness.fixture.nativeElement as HTMLElement);
  });

  afterEach(() => {
    (harness.fixture.nativeElement as HTMLElement).remove();
  });

  function page(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function control(id: string): HTMLInputElement {
    const found = page().querySelector<HTMLInputElement>(`#${id}`);
    if (!found) {
      throw new Error(`no #${id}`);
    }
    return found;
  }

  /** Types like a user: sets the value and fires the input event the form listens to. */
  function type(id: string, value: string): void {
    const input = control(id);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  async function submit(): Promise<void> {
    page().querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();
  }

  function errorsOf(id: string): string {
    return page().querySelector(`#${id}-errors`)?.textContent?.trim() ?? '';
  }

  function url(): string {
    return TestBed.inject(Router).url;
  }

  describe('course form', () => {
    it('shows every error and focuses the first one when submitted with gaps', async () => {
      await harness.navigateByUrl('/courses/new');
      type('course-ects', '');

      await submit();

      expect(errorsOf('course-code')).toBe('Enter the course code, like CSCI-3701.');
      expect(errorsOf('course-name')).toBe('Enter the course name.');
      expect(errorsOf('course-ects')).toBe('Enter a number from 1 to 30.');
      expect(control('course-code').getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(control('course-code'));
      expect(TestBed.inject(CourseStore).courses()).toHaveLength(5); // nothing was added
      expect(url()).toBe('/courses/new');
    });

    it('does not show errors before the user has touched anything', async () => {
      await harness.navigateByUrl('/courses/new');

      expect(errorsOf('course-code')).toBe('');
      expect(control('course-code').getAttribute('aria-invalid')).toBe('false');
    });

    it('adds a course and opens its page', async () => {
      await harness.navigateByUrl('/courses/new');
      type('course-code', 'CSCI-2000');
      type('course-name', 'Algorithms');
      type('course-pace', '3');

      await submit();

      const added = TestBed.inject(CourseStore)
        .courses()
        .find((course) => course.code === 'CSCI-2000');
      expect(added).toMatchObject({ name: 'Algorithms', ects: 6, hoursPerDay: 3, exam: null });
      expect(url()).toBe(`/courses/${added?.id}`);
    });

    it('refuses a code another course already has', async () => {
      await harness.navigateByUrl('/courses/new');
      type('course-code', 'csci-3511');
      await harness.fixture.whenStable(); // let the page re-render (no zone.js to do it)

      expect(errorsOf('course-code')).toBe('You already have a course with this code.');
    });

    it('edits a course: starts from its values and keeps its topics', async () => {
      await harness.navigateByUrl('/courses/csci-3511/edit');

      expect(control('course-code').value).toBe('CSCI-3511'); // its own code isn't "taken"
      expect(control('course-pace').value).toBe('2');

      type('course-pace', '3.5');
      type('course-exam-date', '2027-01-20');
      type('course-exam-start', '10:00');
      await submit();

      const course = TestBed.inject(CourseStore).byId('csci-3511');
      expect(course?.hoursPerDay).toBe(3.5);
      expect(course?.exam).toEqual({ date: '2027-01-20', start: '10:00' });
      expect(course?.topics).toHaveLength(9);
      expect(url()).toBe('/courses/csci-3511');
    });

    it('says so when the course to edit does not exist', async () => {
      await harness.navigateByUrl('/courses/no-such-course/edit');

      expect(page().querySelector('h1')?.textContent).toBe('Course not found');
      expect(page().querySelector('form')).toBeNull();
    });
  });

  describe('course ratings on the course page', () => {
    it('saves a course rating as soon as a number is chosen', async () => {
      await harness.navigateByUrl('/courses/csci-3511');
      const knowledge = page().querySelectorAll<HTMLInputElement>(
        'app-rating-input:first-of-type input[type="radio"]',
      );

      knowledge[4].click();
      await harness.fixture.whenStable();

      expect(TestBed.inject(CourseStore).byId('csci-3511')?.assessment).toEqual({
        knowledge: 5,
        difficulty: 3,
      });
      const saved = JSON.parse(localStorage.getItem('cramless.v1.courses') ?? '[]');
      expect(saved[1].assessment.knowledge).toBe(5);
    });
  });

  describe('topic form', () => {
    it('adds a topic to the course', async () => {
      await harness.navigateByUrl('/courses/csci-3511/topics/new');
      type('topic-title', 'Query plans');
      type('topic-hours', '2.5');

      await submit();

      const topics = TestBed.inject(CourseStore).byId('csci-3511')?.topics ?? [];
      expect(topics.at(-1)).toMatchObject({
        title: 'Query plans',
        estimatedHours: 2.5,
        status: 'not-started',
      });
      expect(url()).toBe('/courses/csci-3511');
    });

    it('edits a topic, including its status from the dropdown', async () => {
      await harness.navigateByUrl('/courses/csci-3511/topics/db2-intro/edit');
      const status = page().querySelector<HTMLSelectElement>('#topic-status');
      if (!status) {
        throw new Error('no status select');
      }
      status.value = 'confident';
      // A browser fires both when an option is picked; the form listens to `input`.
      status.dispatchEvent(new Event('input'));
      status.dispatchEvent(new Event('change'));

      await submit();

      expect(TestBed.inject(CourseStore).byId('csci-3511')?.topics[0].status).toBe('confident');
    });

    /** The five radios of the rating whose question is `question`. */
    function ratingRadios(question: string): HTMLInputElement[] {
      const fieldset = [...page().querySelectorAll('app-rating-input fieldset')].find(
        (f) => f.querySelector('legend')?.textContent?.trim() === question,
      );
      return [...(fieldset?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? [])];
    }

    it('saves a rating given on both questions', async () => {
      await harness.navigateByUrl('/courses/csci-3511/topics/db2-intro/edit');
      ratingRadios('How well do you know it?')[1].click();
      ratingRadios('How hard is it for you?')[3].click();

      await submit();

      expect(TestBed.inject(CourseStore).byId('csci-3511')?.topics[0].assessment).toEqual({
        knowledge: 2,
        difficulty: 4,
      });
      expect(page().textContent).toContain('Know it 2/5 · Difficulty 4/5'); // shown in the row
    });

    it('refuses half a rating and focuses the missing answer', async () => {
      await harness.navigateByUrl('/courses/csci-3511/topics/db2-intro/edit');
      ratingRadios('How well do you know it?')[1].click();

      await submit();

      expect(errorsOf('topic-difficulty')).toBe('Answer this too, or clear the other rating.');
      expect(document.activeElement).toBe(ratingRadios('How hard is it for you?')[0]);
      expect(TestBed.inject(CourseStore).byId('csci-3511')?.topics[0].assessment).toBeUndefined();
    });

    it('removes a rating when both answers are cleared', async () => {
      const store = TestBed.inject(CourseStore);
      store.replaceTopic('csci-3511', 'db2-intro', {
        title: 'Intro',
        estimatedHours: 2,
        status: 'learning',
        assessment: { knowledge: 2, difficulty: 4 },
      });
      await harness.navigateByUrl('/courses/csci-3511/topics/db2-intro/edit');

      for (const clear of [...page().querySelectorAll<HTMLButtonElement>('button.clear')]) {
        clear.click();
      }
      await submit();

      expect(store.byId('csci-3511')?.topics[0].assessment).toBeUndefined();
    });

    it('says so for an unknown topic', async () => {
      await harness.navigateByUrl('/courses/csci-3511/topics/nope/edit');

      expect(page().querySelector('h1')?.textContent).toBe('Not found');
    });
  });

  describe('project form', () => {
    it('needs a deadline', async () => {
      await harness.navigateByUrl('/courses/csci-3511/projects/new');
      type('project-title', 'Indexing report');

      await submit();

      expect(errorsOf('project-deadline')).toBe('Enter the deadline.');
      expect(document.activeElement).toBe(control('project-deadline'));
    });

    it('adds a project to the course it was opened from', async () => {
      await harness.navigateByUrl('/courses/csci-3511/projects/new');
      type('project-title', 'Indexing report');
      type('project-deadline', '2026-12-18');

      await submit();

      expect(TestBed.inject(ProjectStore).forCourse('csci-3511')).toMatchObject([
        { title: 'Indexing report', deadline: '2026-12-18', estimatedHours: 10 },
      ]);
      expect(page().textContent).toContain('Indexing report'); // listed on the course page
    });

    it('warns on the course page when the project could not be saved', async () => {
      await harness.navigateByUrl('/courses/csci-3511/projects/new');
      type('project-title', 'Indexing report');
      type('project-deadline', '2026-12-18');
      const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });

      await submit();
      setItem.mockRestore();

      expect(page().querySelector('[role="alert"]')?.textContent).toContain(
        "Your last change couldn't be saved.",
      );
      expect(page().textContent).toContain('Indexing report'); // still shown for now
    });

    it("won't edit a project through another course's address", async () => {
      await harness.navigateByUrl('/courses/csci-3511/projects/ip-cramless/edit');

      expect(page().querySelector('h1')?.textContent).toBe('Not found');
    });
  });

  describe('dates with a mistyped year', () => {
    it('refuses an exam in the year 20277, which would not load again', async () => {
      await harness.navigateByUrl('/courses/csci-3701/edit');
      type('course-exam-date', '20277-01-18');
      type('course-exam-start', '09:00');
      await submit();

      expect(errorsOf('course-exam-date')).toBe('Check the year: it must be from 2020 to 2035.');
      expect(TestBed.inject(CourseStore).byId('csci-3701')?.exam).toBeNull();
    });

    it('refuses a project deadline too', async () => {
      await harness.navigateByUrl('/courses/csci-3701/projects/new');
      type('project-title', 'Report');
      type('project-deadline', '0202-12-27');
      await submit();

      expect(errorsOf('project-deadline')).toContain('Check the year');
    });
  });

  describe('deleting', () => {
    function press(name: string): void {
      const button = [...page().querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === name,
      );
      if (!button) {
        throw new Error(`no button "${name}"`);
      }
      button.click();
      TestBed.tick();
    }

    it('asks first, and Cancel changes nothing and gives the focus back', async () => {
      await harness.navigateByUrl('/courses/csci-3701/edit');

      press('Delete this course');
      expect(document.activeElement?.textContent?.trim()).toBe('Yes, delete it');
      press('Cancel');

      expect(document.activeElement?.textContent?.trim()).toBe('Delete this course');
      expect(TestBed.inject(CourseStore).courses()).toHaveLength(5);
    });

    it('deletes a course with its projects and classes', async () => {
      const timetable = TestBed.inject(TimetableStore);
      timetable.replaceAll(parsePresetOrThrow(presetFile).timetable);
      await harness.navigateByUrl('/courses/csci-3701/edit');

      press('Delete this course');
      press('Yes, delete it');

      expect(TestBed.inject(CourseStore).byId('csci-3701')).toBeUndefined();
      expect(TestBed.inject(ProjectStore).forCourse('csci-3701')).toEqual([]);
      expect(timetable.classes()).toHaveLength(6); // 8, minus its lecture and exercises
      expect(TestBed.inject(CourseStore).courses()).toHaveLength(4);
    });

    it('deletes one topic, and goes back to the course', async () => {
      await harness.navigateByUrl('/courses/csci-3701/topics/ip-js/edit');
      const before = TestBed.inject(CourseStore).byId('csci-3701')?.topics.length ?? 0;

      press('Delete this topic');
      expect(page().textContent).toContain("Its study sessions go too. This can't be undone.");
      press('Yes, delete it');
      await vi.waitFor(() => expect(url()).toBe('/courses/csci-3701'));

      expect(TestBed.inject(CourseStore).byId('csci-3701')?.topics).toHaveLength(before - 1);
    });

    it('deletes one project', async () => {
      await harness.navigateByUrl('/courses/csci-3701/projects/ip-cramless/edit');

      press('Delete this project');
      press('Yes, delete it');

      expect(TestBed.inject(ProjectStore).byId('ip-cramless')).toBeUndefined();
    });

    it('offers no delete button on a form that adds something', async () => {
      await harness.navigateByUrl('/courses/new');

      expect(page().querySelector('app-confirm-delete')).toBeNull();
    });
  });

  describe('grading parts', () => {
    function press(name: string): void {
      const button = [...page().querySelectorAll('button')].find((b) =>
        b.textContent?.trim().startsWith(name),
      );
      button?.click();
      TestBed.tick();
    }

    it('adds parts to a course without any, and only accepts 100% in total', async () => {
      await harness.navigateByUrl('/courses/csci-3401/grading');
      type('part-name-0', 'Midterm');
      type('part-weight-0', '40');
      press('Add a part');
      expect(document.activeElement?.id).toBe('part-name-1');
      type('part-name-1', 'Final');
      type('part-weight-1', '50');
      await submit();

      expect(page().textContent).toContain('The weights add up to 90%; they must make 100%.');
      expect(TestBed.inject(CourseStore).byId('csci-3401')?.gradeComponents).toEqual([]);

      type('part-weight-1', '60');
      await submit();

      expect(url()).toBe('/courses/csci-3401');
      expect(TestBed.inject(CourseStore).byId('csci-3401')?.gradeComponents).toMatchObject([
        { name: 'Midterm', weight: 40, score: null },
        { name: 'Final', weight: 60, score: null },
      ]);
    });

    it('removes a part', async () => {
      await harness.navigateByUrl('/courses/csci-3701/grading');
      const rows = () => page().querySelectorAll('fieldset').length;
      const before = rows();

      press('Remove');

      expect(rows()).toBe(before - 1);
      expect(document.activeElement?.textContent?.trim()).toBe('Add a part');
    });
  });
});
