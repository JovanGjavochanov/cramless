// The topic form: values, conversions and rules (see course-form.ts for the pattern).
import { max, min, required, schema } from '@angular/forms/signals';
import { LIMITS } from '../../core/limits';
import { Topic, WorkStatus } from '../../core/models';
import { requireNumber } from '../../shared/forms/require-number';
import { requiredText } from '../../shared/forms/required-text';

export interface TopicFormValue {
  title: string;
  estimatedHours: number | null;
  status: WorkStatus;
}

export function topicFormValue(topic?: Topic): TopicFormValue {
  return {
    title: topic?.title ?? '',
    estimatedHours: topic?.estimatedHours ?? 2,
    status: topic?.status ?? 'not-started',
  };
}

/** Keeps the self-assessment of an edited topic; the form doesn't show it yet. */
export function topicFromForm(value: TopicFormValue, existing?: Topic): Omit<Topic, 'id'> {
  const topic: Omit<Topic, 'id'> = {
    title: value.title.trim(),
    estimatedHours: requireNumber(value.estimatedHours),
    status: value.status,
  };
  // Only add the key when there is a value: `assessment` is optional in the model.
  return existing?.assessment ? { ...topic, assessment: existing.assessment } : topic;
}

export const topicSchema = schema<TopicFormValue>((topic) => {
  requiredText(topic.title, 'Enter what the topic is called.');

  const hours = `Enter from ${LIMITS.topicHours.min} to ${LIMITS.topicHours.max} hours.`;
  required(topic.estimatedHours, { message: hours });
  min(topic.estimatedHours, LIMITS.topicHours.min, { message: hours });
  max(topic.estimatedHours, LIMITS.topicHours.max, { message: hours });
});
