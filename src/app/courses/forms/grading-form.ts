// The grading parts form: values, conversions and rules (see course-form.ts for the pattern).
import { applyEach, max, min, required, schema, validate } from '@angular/forms/signals';
import { LIMITS } from '../../core/limits';
import { GradeComponent } from '../../core/models';
import { totalWeight } from '../../grades/grades';
import { requireNumber } from '../../shared/forms/require-number';
import { requiredText } from '../../shared/forms/required-text';

export interface GradingPartValue {
  /** The existing part's id, or a new one, so a score stays with its part. */
  id: string;
  name: string;
  weight: number | null;
}

export interface GradingFormValue {
  parts: GradingPartValue[];
}

export function newPart(): GradingPartValue {
  return { id: crypto.randomUUID(), name: '', weight: null };
}

/** The course's parts, or one empty row to start with. */
export function gradingFormValue(parts: readonly GradeComponent[]): GradingFormValue {
  return {
    parts:
      parts.length === 0
        ? [newPart()]
        : parts.map(({ id, name, weight }) => ({ id, name, weight })),
  };
}

/**
 * Turns valid form values into grading parts. A part that was already there
 * keeps its score; a new one isn't graded yet.
 */
export function gradingFromForm(
  value: GradingFormValue,
  existing: readonly GradeComponent[],
): GradeComponent[] {
  return value.parts.map((part) => ({
    id: part.id,
    name: part.name.trim(),
    weight: requireNumber(part.weight),
    score: existing.find((old) => old.id === part.id)?.score ?? null,
  }));
}

/** The weights so far; an empty one counts as 0. */
export function weightSum(parts: readonly GradingPartValue[]): number {
  return totalWeight(parts.map((part) => ({ weight: part.weight ?? 0 })));
}

export const gradingSchema = schema<GradingFormValue>((grading) => {
  applyEach(grading.parts, (part) => {
    requiredText(part.name, 'Enter what is graded, like Midterm.');
    const message = `Enter from ${LIMITS.weight.min} to ${LIMITS.weight.max} percent.`;
    required(part.weight, { message });
    min(part.weight, LIMITS.weight.min, { message });
    max(part.weight, LIMITS.weight.max, { message });
  });
  // The same rule as the saved data: 100% together, or no parts at all.
  validate(grading.parts, ({ value }) => {
    const sum = weightSum(value());
    return value().length === 0 || sum === 100
      ? undefined
      : { kind: 'weights', message: `The weights add up to ${sum}%; they must make 100%.` };
  });
});
