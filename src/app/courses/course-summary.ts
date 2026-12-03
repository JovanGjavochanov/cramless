// Small pure helpers for showing a course: no Angular, so they're tested on their own.
import { Topic, WorkStatus } from '../core/models';

/** The total work in a course's topics, in hours. */
export function totalTopicHours(topics: readonly Topic[]): number {
  return topics.reduce((sum, topic) => sum + topic.estimatedHours, 0);
}

/** How many topics have each status, e.g. "2 of 8 confident". */
export function countByStatus(topics: readonly Topic[], status: WorkStatus): number {
  return topics.filter((topic) => topic.status === status).length;
}

const STATUS_LABELS: Record<WorkStatus, string> = {
  'not-started': 'Not started',
  learning: 'Learning',
  confident: 'Confident',
};

/** The words shown for a status. A Record makes the compiler check every status has one. */
export function statusLabel(status: WorkStatus): string {
  return STATUS_LABELS[status];
}

/** "1 hour", "2.5 hours": a number with the right word after it. */
export function formatHours(hours: number): string {
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

/** Every status in order, for the status dropdowns. */
export const WORK_STATUSES: readonly WorkStatus[] = ['not-started', 'learning', 'confident'];
