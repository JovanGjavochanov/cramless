import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import presetFile from '../../../../public/presets/uacs-cs-sem5.json';
import { Course } from '../../core/models';
import { parsePreset } from '../../data/parse-preset';
import {
  courseFormValue,
  courseFromForm,
  CourseFormValue,
  courseSchema,
  normalizeCode,
} from './course-form';

function databases2(): Course {
  const result = parsePreset(presetFile);
  if (!result.ok) {
    throw new Error(result.errors.join('\n'));
  }
  return result.value.courses[1];
}

/** A real Signal Form around `value`, with "CSCI-3511" already taken by another course. */
function courseForm(value: Partial<CourseFormValue>) {
  const model = signal({ ...courseFormValue(), code: 'CSCI-1000', name: 'Test', ...value });
  return TestBed.runInInjectionContext(() => form(model, courseSchema(() => ['CSCI-3511'])));
}

function messages(field: { errors: () => readonly { message?: string }[] }): (string | undefined)[] {
  return field.errors().map((error) => error.message);
}

describe('course form', () => {
  describe('values', () => {
    it('starts a new course at 6 ECTS and 2 hours a day, with no exam', () => {
      expect(courseFormValue()).toEqual({
        code: '',
        name: '',
        ects: 6,
        semester: '',
        hoursPerDay: 2,
        examDate: '',
        examStart: '',
      });
    });

    it('turns an existing course into form values and back without losing anything', () => {
      const course = { ...databases2(), exam: { date: '2027-01-20', start: '10:00' } };
      const { id: _id, ...withoutId } = course;

      expect(courseFromForm(courseFormValue(course), course)).toEqual(withoutId);
    });

    it('can take the semester away again', () => {
      const course = databases2();
      expect(course.semester).toBe(5);

      const saved = courseFromForm({ ...courseFormValue(course), semester: '' }, course);

      expect(saved.semester).toBeUndefined();
    });

    it('trims the text and gives a new course empty topics and grading', () => {
      const course = courseFromForm({ ...courseFormValue(), code: ' CSCI-1 ', name: ' Maths ' });

      expect(course.code).toBe('CSCI-1');
      expect(course.name).toBe('Maths');
      expect(course.topics).toEqual([]);
      expect(course.gradeComponents).toEqual([]);
      expect(course.exam).toBeNull();
    });

    it('fails loudly if called with a missing number', () => {
      expect(() => courseFromForm({ ...courseFormValue(), ects: null })).toThrow();
    });
  });

  describe('rules', () => {
    it('accepts a complete course', () => {
      expect(courseForm({})().valid()).toBe(true);
    });

    it('rejects a name of only spaces', () => {
    expect(messages(courseForm({ name: '   ' }).name())).toEqual(['Enter the course name.']);
  });

  it('needs a code and a name', () => {
      const f = courseForm({ code: '', name: '' });

      expect(messages(f.code())).toEqual(['Enter the course code, like CSCI-3701.']);
      expect(messages(f.name())).toEqual(['Enter the course name.']);
    });

    it.each(['CSCI-3511', 'csci-3511', ' CSCI-3511 '])('rejects %j, a code another course has', (code) => {
      expect(messages(courseForm({ code }).code())).toEqual([
        'You already have a course with this code.',
      ]);
    });

    it.each([
      [null, false],
      [0, false],
      [1, true],
      [30, true],
      [31, false],
    ])('ECTS %s valid: %s', (ects, valid) => {
      expect(courseForm({ ects }).ects().valid()).toBe(valid);
    });

    it.each([
      [null, false],
      [0.25, false],
      [0.5, true],
      [12, true],
      [13, false],
    ])('hours a day %s valid: %s', (hoursPerDay, valid) => {
      expect(courseForm({ hoursPerDay }).hoursPerDay().valid()).toBe(valid);
    });

    it('needs both the exam date and time, or neither', () => {
      expect(courseForm({ examDate: '2027-01-20' }).examStart().errors()).toHaveLength(1);
      expect(courseForm({ examStart: '10:00' }).examDate().errors()).toHaveLength(1);
      expect(courseForm({ examDate: '2027-01-20', examStart: '10:00' })().valid()).toBe(true);
    });

    it('updates the exam rule when the other field changes', () => {
      const f = courseForm({ examDate: '2027-01-20' });
      expect(f.examStart().valid()).toBe(false);

      f.examStart().value.set('10:00');

      expect(f.examStart().valid()).toBe(true);
    });
  });

  it('compares codes ignoring case and spaces', () => {
    expect(normalizeCode(' csci-3701 ')).toBe('CSCI-3701');
  });
});
