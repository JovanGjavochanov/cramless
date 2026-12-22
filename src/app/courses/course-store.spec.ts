import { TestBed } from '@angular/core/testing';
import presetFile from '../../../public/presets/uacs-cs-sem5.json';
import { Course } from '../core/models';
import { TODAY } from '../core/today';
import { parseCourses, parsePreset } from '../data/parse-preset';
import { CourseStore } from './course-store';

const SAVED_KEY = 'cramless.v1.courses';

/** The real preset's courses, checked, so the tests use real data. */
function presetCourses(): Course[] {
  const result = parsePreset(presetFile);
  if (!result.ok) {
    throw new Error(result.errors.join('\n'));
  }
  return result.value.courses;
}

function savedCourses(): unknown {
  return JSON.parse(localStorage.getItem(SAVED_KEY) ?? 'null');
}

describe('CourseStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts empty on a first visit', () => {
    const store = TestBed.inject(CourseStore);

    expect(store.courses()).toEqual([]);
    expect(store.loadStatus).toBe('missing');
  });

  it('loads the courses saved in an earlier visit', () => {
    localStorage.setItem(SAVED_KEY, JSON.stringify(presetCourses()));

    const store = TestBed.inject(CourseStore);

    expect(store.loadStatus).toBe('ok');
    expect(store.courses()).toHaveLength(5);
  });

  it('starts empty and reports why when the saved courses are corrupt', () => {
    localStorage.setItem(SAVED_KEY, JSON.stringify([{ id: 'x', name: 'No code' }]));

    const store = TestBed.inject(CourseStore);

    expect(store.courses()).toEqual([]);
    expect(store.loadStatus).toBe('corrupt');
    expect(store.loadErrors).toContain('courses[0].code: expected a non-empty string');
  });

  it('adds a course with a new id and saves it', () => {
    const store = TestBed.inject(CourseStore);
    const { id: _ignored, ...withoutId } = presetCourses()[0];

    const id = store.add(withoutId);

    expect(store.byId(id)?.name).toBe('Data Security');
    expect(savedCourses()).toEqual(store.courses());
  });

  it('updates immutably: a new array, a new object for the changed course, the rest reused', () => {
    const store = TestBed.inject(CourseStore);
    store.replaceAll(presetCourses());
    const before = store.courses();

    store.update('csci-3511', { hoursPerDay: 3 });
    const after = store.courses();

    expect(after).not.toBe(before);
    expect(after[1]).not.toBe(before[1]);
    expect(after[1].hoursPerDay).toBe(3);
    expect(after[0]).toBe(before[0]);
    expect(before[1].hoursPerDay).toBe(2); // the old array wasn't changed
  });

  it('removes a course and saves the shorter list', () => {
    const store = TestBed.inject(CourseStore);
    store.replaceAll(presetCourses());

    store.remove('csci-3701');

    expect(store.byId('csci-3701')).toBeUndefined();
    expect(store.courses()).toHaveLength(4);
    expect(savedCourses()).toHaveLength(4);
  });

  it('keeps the change in memory and reports it when saving fails', () => {
    const store = TestBed.inject(CourseStore);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    store.replaceAll(presetCourses());

    expect(store.courses()).toHaveLength(5);
    expect(store.saveFailed()).toBe(true);
  });

  it('adds a topic to one course and saves it', () => {
    const store = TestBed.inject(CourseStore);
    store.replaceAll(presetCourses());
    const before = store.courses();

    const topicId = store.addTopic('csci-3511', {
      title: 'Query plans',
      estimatedHours: 3,
      status: 'not-started',
    });

    const course = store.byId('csci-3511');
    expect(course?.topics.at(-1)).toEqual({
      id: topicId,
      title: 'Query plans',
      estimatedHours: 3,
      status: 'not-started',
    });
    expect(store.courses()[0]).toBe(before[0]); // other courses are reused
    expect(before[1].topics).toHaveLength(9); // the old array wasn't changed
    expect(savedCourses()).toEqual(store.courses());
  });

  it('replaces one topic, keeping its id and the other topics', () => {
    const store = TestBed.inject(CourseStore);
    store.replaceAll(presetCourses());
    const before = store.byId('csci-3511');

    store.replaceTopic('csci-3511', 'db2-intro', {
      title: 'Intro',
      estimatedHours: 2,
      status: 'confident',
    });

    const after = store.byId('csci-3511');
    expect(after?.topics[0]).toEqual({
      id: 'db2-intro',
      title: 'Intro',
      estimatedHours: 2,
      status: 'confident',
    });
    expect(after?.topics[1]).toBe(before?.topics[1]);
    expect(before?.topics[0].status).toBe('not-started');
  });

  it('drops a cleared rating when replacing a topic (a merge would keep it)', () => {
    const store = TestBed.inject(CourseStore);
    store.replaceAll(presetCourses());
    store.replaceTopic('csci-3511', 'db2-intro', {
      title: 'Intro',
      estimatedHours: 2,
      status: 'learning',
      assessment: { knowledge: 2, difficulty: 4 },
    });

    store.replaceTopic('csci-3511', 'db2-intro', {
      title: 'Intro',
      estimatedHours: 2,
      status: 'learning',
    });

    expect(store.byId('csci-3511')?.topics[0].assessment).toBeUndefined();
  });

  it('exposes a read-only view', () => {
    const store = TestBed.inject(CourseStore);

    expect('set' in store.courses).toBe(false);
  });
});

describe('CourseStore topics', () => {
  function withTopic(status: 'not-started' | 'learning'): CourseStore {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [{ provide: TODAY, useValue: '2026-12-08' }] });
    const store = TestBed.inject(CourseStore);
    store.replaceAll([
      {
        ...presetCourses()[0],
        id: 'ds',
        topics: [
          { id: 't1', title: 'Ciphers', estimatedHours: 4, status },
          { id: 't2', title: 'Keys', estimatedHours: 2, status: 'not-started' },
        ],
      },
    ]);
    return store;
  }

  const topic = { title: 'Ciphers', estimatedHours: 4 };

  it('remembers the day a topic became "learning", and forgets it when it stops', () => {
    const store = withTopic('not-started');

    store.replaceTopic('ds', 't1', { ...topic, status: 'learning' });
    expect(store.byId('ds')?.topics[0].learningSince).toBe('2026-12-08');

    // Still there after another edit and a reload, so it passes the storage check too.
    store.replaceTopic('ds', 't1', { ...topic, title: 'Ciphers 1', status: 'learning' });
    const saved = parseCourses(savedCourses());
    expect(saved.ok && saved.value[0].topics[0].learningSince).toBe('2026-12-08');

    store.replaceTopic('ds', 't1', { ...topic, status: 'confident' });
    expect(store.byId('ds')?.topics[0]).not.toHaveProperty('learningSince');
  });

  it('gives no date to a topic that was "learning" from the start', () => {
    const store = withTopic('learning');

    store.replaceTopic('ds', 't1', { ...topic, title: 'Ciphers 1', status: 'learning' });

    expect(store.byId('ds')?.topics[0]).not.toHaveProperty('learningSince');
  });

  it('removes one topic and saves the rest', () => {
    const store = withTopic('not-started');

    store.removeTopic('ds', 't1');

    expect(store.byId('ds')?.topics.map((t) => t.id)).toEqual(['t2']);
    expect(savedCourses()).toMatchObject([{ topics: [{ id: 't2' }] }]);
  });
});
