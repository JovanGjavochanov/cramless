// Checks one session of the saved plan.
import { SessionStatus, SessionTarget, StudySession } from '../core/models';
import { asObject, at, readDate, readNumber, readOneOf, readString, readTime } from './readers';

const SESSION_STATUSES: readonly SessionStatus[] = ['planned', 'done', 'missed'];
const TARGET_KINDS: readonly SessionTarget['kind'][] = ['topic', 'project', 'review'];

export function parseSession(value: unknown, path: string, errors: string[]): StudySession | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const target = parseSessionTarget(obj['target'], at(path, 'target'), errors);
  if (typeof obj['pinned'] !== 'boolean') {
    errors.push(`${at(path, 'pinned')}: expected true or false`);
  }
  return {
    id: readString(obj, 'id', path, errors),
    target: target ?? { kind: 'project', projectId: '' },
    date: readDate(obj, 'date', path, errors),
    start: readTime(obj, 'start', path, errors),
    minutes: readNumber(obj, 'minutes', path, errors, 1, 24 * 60),
    status: readOneOf(obj, 'status', path, errors, SESSION_STATUSES),
    pinned: obj['pinned'] === true,
  };
}

function parseSessionTarget(value: unknown, path: string, errors: string[]): SessionTarget | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  // The discriminant decides which other fields must be there.
  switch (readOneOf(obj, 'kind', path, errors, TARGET_KINDS)) {
    case 'topic':
      return {
        kind: 'topic',
        courseId: readString(obj, 'courseId', path, errors),
        topicId: readString(obj, 'topicId', path, errors),
      };
    case 'project':
      return { kind: 'project', projectId: readString(obj, 'projectId', path, errors) };
    case 'review':
      return { kind: 'review', courseId: readString(obj, 'courseId', path, errors) };
  }
}
