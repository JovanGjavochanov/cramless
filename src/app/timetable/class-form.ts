// The form that adds a class: its values and rules (see course-form.ts for the pattern).
import { apply, required, schema } from '@angular/forms/signals';
import {
  blockFormValue,
  BlockFormValue,
  blockSchema,
} from '../availability/forms/availability-forms';
import { ClassKind, ClassMeeting } from '../core/models';

export interface ClassFormValue {
  /** "" until a course is chosen. */
  courseId: string;
  kind: ClassKind;
  /** A day and two times, exactly like a free-time block. */
  time: BlockFormValue;
}

export const CLASS_KIND_LABELS: Record<ClassKind, string> = {
  lecture: 'Lecture',
  exercises: 'Exercises',
};

export function classFormValue(): ClassFormValue {
  return { courseId: '', kind: 'lecture', time: blockFormValue() };
}

export function classFromForm({ courseId, kind, time }: ClassFormValue): ClassMeeting {
  return { courseId, kind, weekday: time.weekday, start: time.start, end: time.end };
}

/** The time rules (end after start, no overlap) are the ones free-time blocks use. */
export function classSchema(existing: () => readonly ClassMeeting[]) {
  return schema<ClassFormValue>((value) => {
    required(value.courseId, { message: 'Choose the course.' });
    apply(value.time, blockSchema(existing));
  });
}
