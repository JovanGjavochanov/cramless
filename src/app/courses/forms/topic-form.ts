// The topic form: values, conversions and rules (see course-form.ts for the pattern).
import { max, min, required, schema, validate } from '@angular/forms/signals';
import { LIMITS } from '../../core/limits';
import { Rating, Topic, WorkStatus } from '../../core/models';
import { requireNumber } from '../../shared/forms/require-number';
import { requiredText } from '../../shared/forms/required-text';

export interface TopicFormValue {
  title: string;
  estimatedHours: number | null;
  status: WorkStatus;
  /** The self-assessment; null means "not rated yet", which is allowed for a topic. */
  knowledge: Rating | null;
  difficulty: Rating | null;
}

export function topicFormValue(topic?: Topic): TopicFormValue {
  return {
    title: topic?.title ?? '',
    estimatedHours: topic?.estimatedHours ?? 2,
    status: topic?.status ?? 'not-started',
    knowledge: topic?.assessment?.knowledge ?? null,
    difficulty: topic?.assessment?.difficulty ?? null,
  };
}

/** Turns valid form values into topic data. Only call this after the form passed validation. */
export function topicFromForm(value: TopicFormValue): Omit<Topic, 'id'> {
  const topic: Omit<Topic, 'id'> = {
    title: value.title.trim(),
    estimatedHours: requireNumber(value.estimatedHours),
    status: value.status,
  };
  // `assessment` is optional in the model: only add the key when both answers are there.
  return value.knowledge !== null && value.difficulty !== null
    ? { ...topic, assessment: { knowledge: value.knowledge, difficulty: value.difficulty } }
    : topic;
}

export const topicSchema = schema<TopicFormValue>((topic) => {
  requiredText(topic.title, 'Enter what the topic is called.');

  const hours = `Enter from ${LIMITS.topicHours.min} to ${LIMITS.topicHours.max} hours.`;
  required(topic.estimatedHours, { message: hours });
  min(topic.estimatedHours, LIMITS.topicHours.min, { message: hours });
  max(topic.estimatedHours, LIMITS.topicHours.max, { message: hours });

  // Rating a topic is optional, but half a rating can't be stored: it's both answers or neither.
  validate(topic.difficulty, ({ value, valueOf }) =>
    valueOf(topic.knowledge) !== null && value() === null
      ? { kind: 'half-rated', message: 'Answer this too, or clear the other rating.' }
      : undefined,
  );
  validate(topic.knowledge, ({ value, valueOf }) =>
    valueOf(topic.difficulty) !== null && value() === null
      ? { kind: 'half-rated', message: 'Answer this too, or clear the other rating.' }
      : undefined,
  );
});
