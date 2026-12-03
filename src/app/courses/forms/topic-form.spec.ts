import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { Topic } from '../../core/models';
import { topicFormValue, topicFromForm, TopicFormValue, topicSchema } from './topic-form';

function topicForm(value: Partial<TopicFormValue>) {
  const model = signal({ ...topicFormValue(), title: 'Joins', ...value });
  return TestBed.runInInjectionContext(() => form(model, topicSchema));
}

describe('topic form', () => {
  it('starts a new topic at 2 hours, not started', () => {
    expect(topicFormValue()).toEqual({ title: '', estimatedHours: 2, status: 'not-started' });
  });

  it('keeps the self-assessment of an edited topic', () => {
    const topic: Topic = {
      id: 't1',
      title: 'Joins',
      estimatedHours: 3,
      status: 'learning',
      assessment: { knowledge: 2, difficulty: 4 },
    };

    expect(topicFromForm({ ...topicFormValue(topic), title: ' Joins 2 ' }, topic)).toEqual({
      title: 'Joins 2',
      estimatedHours: 3,
      status: 'learning',
      assessment: { knowledge: 2, difficulty: 4 },
    });
  });

  it('leaves out the assessment key when there is none', () => {
    expect('assessment' in topicFromForm(topicFormValue())).toBe(false);
  });

  it.each(['', '   '])('rejects the title %j with one message', (title) => {
    // Only spaces would be saved as "" after trimming, which the storage validator rejects.
    expect(topicForm({ title }).title().errors().map((e) => e.message)).toEqual([
      'Enter what the topic is called.',
    ]);
  });

  it.each([
    [null, false],
    [0, false],
    [0.5, true],
    [200, true],
    [201, false],
  ])('hours %s valid: %s', (estimatedHours, valid) => {
    expect(topicForm({ estimatedHours }).estimatedHours().valid()).toBe(valid);
  });
});
