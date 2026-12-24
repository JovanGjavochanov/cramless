// The course form: what the inputs hold, how a Course becomes form values and
// back, and the validation rules. The page component only wires these to inputs.
import { max, min, required, schema, validate } from '@angular/forms/signals';
import { LIMITS } from '../../core/limits';
import { Course } from '../../core/models';
import { requireNumber } from '../../shared/forms/require-number';
import { requiredText } from '../../shared/forms/required-text';
import { validDate } from '../../shared/forms/valid-date';

/**
 * What the inputs hold. Numbers are `number | null` because an empty number
 * input gives null. Dates and times stay strings: <input type="date"> and
 * <input type="time"> give "2027-01-18" and "16:00", the same format as the model.
 */
export interface CourseFormValue {
  code: string;
  name: string;
  ects: number | null;
  /** "1" to "8", or "" for not set: a <select> only holds text. */
  semester: string;
  hoursPerDay: number | null;
  examDate: string;
  examStart: string;
}

/** The starting values: the course being edited, or sensible defaults for a new one. */
export function courseFormValue(course?: Course): CourseFormValue {
  return {
    code: course?.code ?? '',
    name: course?.name ?? '',
    ects: course?.ects ?? 6, // most UACS courses are 6 ECTS
    semester: course?.semester?.toString() ?? '',
    hoursPerDay: course?.hoursPerDay ?? 2, // at least 2 hours a day was the agreed minimum
    examDate: course?.exam?.date ?? '',
    examStart: course?.exam?.start ?? '',
  };
}

/**
 * Turns valid form values into course data. When editing, the parts the form
 * doesn't show (topics, grading, self-assessment) are kept from `existing`.
 * Only call this after the form passed validation.
 */
export function courseFromForm(value: CourseFormValue, existing?: Course): Omit<Course, 'id'> {
  return {
    code: value.code.trim(),
    name: value.name.trim(),
    ects: requireNumber(value.ects),
    semester: value.semester === '' ? undefined : Number(value.semester),
    hoursPerDay: requireNumber(value.hoursPerDay),
    exam:
      value.examDate !== '' && value.examStart !== ''
        ? { date: value.examDate, start: value.examStart }
        : null,
    topics: existing?.topics ?? [],
    gradeComponents: existing?.gradeComponents ?? [],
    assessment: existing?.assessment ?? { knowledge: 3, difficulty: 3 },
  };
}

/** Course codes compared the way people read them: "csci-3701 " is the same as "CSCI-3701". */
export function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * The rules. `otherCodes` gives the codes of every other course, so two
 * courses can't share a code (it's a function, so it always reads the current list).
 */
export function courseSchema(otherCodes: () => readonly string[]) {
  return schema<CourseFormValue>((course) => {
    requiredText(course.code, 'Enter the course code, like CSCI-3701.');
    validate(course.code, ({ value }) =>
      otherCodes().map(normalizeCode).includes(normalizeCode(value()))
        ? { kind: 'taken', message: 'You already have a course with this code.' }
        : undefined,
    );

    requiredText(course.name, 'Enter the course name.');

    const ects = `Enter a number from ${LIMITS.ects.min} to ${LIMITS.ects.max}.`;
    required(course.ects, { message: ects });
    min(course.ects, LIMITS.ects.min, { message: ects });
    max(course.ects, LIMITS.ects.max, { message: ects });

    const pace = `Enter from ${LIMITS.hoursPerDay.min} to ${LIMITS.hoursPerDay.max} hours.`;
    required(course.hoursPerDay, { message: pace });
    min(course.hoursPerDay, LIMITS.hoursPerDay.min, { message: pace });
    max(course.hoursPerDay, LIMITS.hoursPerDay.max, { message: pace });

    validDate(course.examDate);
    // The exam is optional, but a date without a time (or the other way round) is a mistake.
    validate(course.examStart, ({ value, valueOf }) =>
      valueOf(course.examDate) !== '' && value() === ''
        ? { kind: 'exam-start', message: 'Add the start time too, or clear the date.' }
        : undefined,
    );
    validate(course.examDate, ({ value, valueOf }) =>
      valueOf(course.examStart) !== '' && value() === ''
        ? { kind: 'exam-date', message: 'Add the date too, or clear the time.' }
        : undefined,
    );
  });
}
