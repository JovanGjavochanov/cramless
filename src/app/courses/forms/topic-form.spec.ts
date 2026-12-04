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
  it('starts a new topic at 2 hours, not started, not rated', () => {
    expect(topicFormValue()).toEqual({
      title: '',
      estimatedHours: 2,
      status: 'not-started',
      knowledge: null,
      difficulty: null,
    });
  });

  it('turns a rated topic into form values and back', () => {
    const topic: Topic = {
      id: 't1',
      title: 'Joins',
      estimatedHours: 3,
      status: 'learning',
      assessment: { knowledge: 2, difficulty: 4 },
    };
    const { id: _id, ...withoutId } = topic;

    expect(topicFromForm(topicFormValue(topic))).toEqual(withoutId);
  });

  it('leaves out the assessment key when the topic is not rated', () => {
    expect('assessment' in topicFromForm(topicFormValue())).toBe(false);
  });

  it.each(['', '   '])('rejects the title %j with one message', (title) => {
    // Only spaces would be saved as "" after trimming, which the storage validator rejects.
    expect(
      topicForm({ title })
        .title()
        .errors()
        .map((e) => e.message),
    ).toEqual(['Enter what the topic is called.']);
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

  it('accepts a topic rated on both questions, or on neither', () => {
    expect(topicForm({ knowledge: 2, difficulty: 4 })().valid()).toBe(true);
    expect(topicForm({ knowledge: null, difficulty: null })().valid()).toBe(true);
  });

  it('rejects half a rating, with the message on the missing answer', () => {
    const onlyKnowledge = topicForm({ knowledge: 2 });
    const onlyDifficulty = topicForm({ difficulty: 4 });

    expect(onlyKnowledge.knowledge().valid()).toBe(true);
    expect(
      onlyKnowledge
        .difficulty()
        .errors()
        .map((e) => e.message),
    ).toEqual(['Answer this too, or clear the other rating.']);
    expect(onlyDifficulty.knowledge().valid()).toBe(false);
  });
});
