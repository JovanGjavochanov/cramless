// The timetable page with the real stores, and TimetableStore's saving and loading.
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import presetFile from '../../../public/presets/uacs-cs-sem5.json';
import { ClassMeeting, Course } from '../core/models';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
import { PRESET_URL } from '../onboarding/onboarding-panel';
import { TimetablePage } from './timetable-page';
import { TimetableStore } from './timetable-store';

const KEY = 'cramless.v1.timetable';

const course: Course = {
  id: 'csci-3401',
  code: 'CSCI-3401',
  name: 'Data Security',
  ects: 6,
  hoursPerDay: 2,
  exam: null,
  topics: [],
  gradeComponents: [],
  assessment: { knowledge: 3, difficulty: 3 },
};

const lecture: ClassMeeting = {
  courseId: 'csci-3401',
  kind: 'lecture',
  weekday: 'fri',
  start: '17:00',
  end: '21:00',
};

function setUp(): void {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: TODAY, useValue: '2026-12-18' }, // a Friday
    ],
  });
}

beforeEach(() => {
  localStorage.clear();
  setUp();
});

describe('TimetableStore', () => {
  it('sorts classes by day and time, and keeps them after a reload', () => {
    const store = TestBed.inject(TimetableStore);
    store.add(lecture);
    store.add({ ...lecture, weekday: 'mon' });
    store.add({ ...lecture, start: '09:00', end: '11:00' });

    TestBed.resetTestingModule();
    setUp();

    const classes = TestBed.inject(TimetableStore).classes();
    expect(classes.map((c) => `${c.weekday} ${c.start}`)).toEqual([
      'mon 17:00',
      'fri 09:00',
      'fri 17:00',
    ]);
  });

  it("removes one class, or all of a course's classes", () => {
    const store = TestBed.inject(TimetableStore);
    store.replaceAll([
      lecture,
      { ...lecture, weekday: 'mon' },
      { ...lecture, weekday: 'tue', courseId: 'other' },
    ]);

    store.remove(store.classes()[0]);
    expect(store.classes().map((c) => c.weekday)).toEqual(['tue', 'fri']);

    store.removeForCourse('csci-3401');
    expect(store.classes().map((c) => c.courseId)).toEqual(['other']);
  });

  it('starts empty and says why when the saved data is broken', () => {
    localStorage.setItem(KEY, JSON.stringify([{ ...lecture, end: '16:00' }]));

    const store = TestBed.inject(TimetableStore);

    expect(store.classes()).toEqual([]);
    expect(store.loadErrors[0]).toContain('timetable[0]');
  });
});

describe('TimetablePage', () => {
  let fixture: ComponentFixture<TimetablePage>;

  function render(): HTMLElement {
    fixture = TestBed.createComponent(TimetablePage);
    TestBed.tick();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: HTMLElement) => el.textContent?.replace(/\s+/g, ' ') ?? '';

  function type(el: HTMLElement, selector: string, value: string): void {
    const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  }

  it('asks for courses first', () => {
    const el = render();

    expect(text(el)).toContain('your courses come first');
    expect(el.querySelector('form')).toBeNull();
  });

  it("offers the preset's classes, but only for courses the user has", async () => {
    TestBed.inject(CourseStore).replaceAll([course]);
    const el = render();
    TestBed.inject(HttpTestingController).expectOne(PRESET_URL).flush(structuredClone(presetFile));
    await fixture.whenStable();

    expect(text(el)).toContain('has 1 class for your courses');
    el.querySelector<HTMLButtonElement>('app-preset-timetable button')?.click();
    await fixture.whenStable();

    expect(TestBed.inject(TimetableStore).classes()).toEqual([lecture]);
    expect(text(el)).toContain('Friday');
    expect(text(el)).toContain('17:00–21:00');
  });

  it('says so when the preset cannot be loaded', async () => {
    TestBed.inject(CourseStore).replaceAll([course]);
    const el = render();
    TestBed.inject(HttpTestingController).expectOne(PRESET_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(text(el)).toContain("The UACS timetable couldn't be loaded.");
  });

  it('adds a class, refuses an overlapping one, and removes it again', async () => {
    TestBed.inject(CourseStore).replaceAll([course]);
    const store = TestBed.inject(TimetableStore);
    store.add(lecture);
    const el = render();
    const submit = async () => {
      el.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
      await fixture.whenStable();
    };

    await submit();
    expect(text(el)).toContain('Choose the course.');

    type(el, '#class-course', 'csci-3401');
    type(el, '#class-kind', 'exercises');
    type(el, '#class-day', 'fri');
    type(el, '#class-start', '16:00');
    type(el, '#class-end', '18:00');
    await submit();
    expect(text(el)).toContain('This overlaps Friday 17:00–21:00.');
    expect(store.classes()).toHaveLength(1);

    type(el, '#class-end', '17:00');
    await submit();
    expect(store.classes()[0]).toEqual({
      courseId: 'csci-3401',
      kind: 'exercises',
      weekday: 'fri',
      start: '16:00',
      end: '17:00',
    });

    el.querySelector<HTMLButtonElement>('app-class-list button')?.click();
    await fixture.whenStable();
    expect(store.classes()).toEqual([lecture]);
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'Removed Friday 16:00–17:00.',
    );
  });
});
