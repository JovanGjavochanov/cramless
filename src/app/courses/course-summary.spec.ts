import { Topic } from '../core/models';
import {
  assessmentSummary,
  countByStatus,
  formatHours,
  statusLabel,
  totalTopicHours,
} from './course-summary';

function topic(estimatedHours: number, status: Topic['status']): Topic {
  return { id: `t${estimatedHours}${status}`, title: 'A topic', estimatedHours, status };
}

describe('course summary helpers', () => {
  const topics = [topic(2, 'confident'), topic(3.5, 'learning'), topic(4, 'confident')];

  it('adds up the hours of every topic', () => {
    expect(totalTopicHours(topics)).toBe(9.5);
  });

  it('gives 0 hours for a course with no topics', () => {
    expect(totalTopicHours([])).toBe(0);
  });

  it('counts the topics with a status', () => {
    expect(countByStatus(topics, 'confident')).toBe(2);
    expect(countByStatus(topics, 'not-started')).toBe(0);
  });

  it.each([
    ['not-started', 'Not started'],
    ['learning', 'Learning'],
    ['confident', 'Confident'],
  ] as const)('labels %s as "%s"', (status, label) => {
    expect(statusLabel(status)).toBe(label);
  });

  it.each([
    [1, '1 hour'],
    [0.5, '0.5 hours'],
    [2.5, '2.5 hours'],
    [0, '0 hours'],
  ])('writes %d as "%s"', (hours, text) => {
    expect(formatHours(hours)).toBe(text);
  });

  it('summarises a rating, and says nothing for an unrated topic', () => {
    expect(assessmentSummary({ knowledge: 2, difficulty: 4 })).toBe('Know it 2/5 · Difficulty 4/5');
    expect(assessmentSummary(undefined)).toBe('');
  });
});
