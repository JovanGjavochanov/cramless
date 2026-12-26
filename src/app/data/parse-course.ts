// Checks one course with everything in it, and one project.
import { LIMITS, SEMESTERS } from '../core/limits';
import {
  Course,
  Exam,
  GradeComponent,
  Project,
  Rating,
  SelfAssessment,
  Topic,
  WorkStatus,
} from '../core/models';
import { totalWeight } from '../grades/grades';
import {
  asObject,
  at,
  checkUniqueIds,
  readDate,
  readList,
  readNumber,
  readOneOf,
  readString,
  readTime,
} from './readers';

const RATINGS: readonly Rating[] = [1, 2, 3, 4, 5];
const WORK_STATUSES: readonly WorkStatus[] = ['not-started', 'learning', 'confident'];

export function parseCourse(value: unknown, path: string, errors: string[]): Course | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  // `exam` may be null on purpose: the date isn't announced yet.
  const exam = obj['exam'] === null ? null : parseExam(obj['exam'], at(path, 'exam'), errors);
  const assessment = parseAssessment(obj['assessment'], at(path, 'assessment'), errors);

  const course: Course = {
    id: readString(obj, 'id', path, errors),
    code: readString(obj, 'code', path, errors),
    name: readString(obj, 'name', path, errors),
    ects: readNumber(obj, 'ects', path, errors, LIMITS.ects.min, LIMITS.ects.max),
    hoursPerDay: readNumber(
      obj,
      'hoursPerDay',
      path,
      errors,
      LIMITS.hoursPerDay.min,
      LIMITS.hoursPerDay.max,
    ),
    exam,
    topics: readList(obj, 'topics', path, errors, parseTopic),
    gradeComponents: readList(obj, 'gradeComponents', path, errors, parseGradeComponent),
    assessment: assessment ?? { knowledge: 1, difficulty: 1 },
  };

  // Optional: courses saved before Dec 24 have no semester, and that's valid.
  if (obj['semester'] !== undefined) {
    course.semester = readOneOf(obj, 'semester', path, errors, SEMESTERS);
  }

  checkUniqueIds(course.topics, at(path, 'topics'), errors);
  checkUniqueIds(course.gradeComponents, at(path, 'gradeComponents'), errors);
  checkWeights(course.gradeComponents, at(path, 'gradeComponents'), errors);
  return course;
}

function parseExam(value: unknown, path: string, errors: string[]): Exam | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  return { date: readDate(obj, 'date', path, errors), start: readTime(obj, 'start', path, errors) };
}

function parseAssessment(value: unknown, path: string, errors: string[]): SelfAssessment | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  return {
    knowledge: readOneOf(obj, 'knowledge', path, errors, RATINGS),
    difficulty: readOneOf(obj, 'difficulty', path, errors, RATINGS),
  };
}

function parseTopic(value: unknown, path: string, errors: string[]): Topic | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const topic: Topic = {
    id: readString(obj, 'id', path, errors),
    title: readString(obj, 'title', path, errors),
    estimatedHours: readNumber(
      obj,
      'estimatedHours',
      path,
      errors,
      LIMITS.topicHours.min,
      LIMITS.topicHours.max,
    ),
    status: readOneOf(obj, 'status', path, errors, WORK_STATUSES),
  };
  // Optional fields: only read them when the file has them.
  if (obj['learningSince'] !== undefined) {
    topic.learningSince = readDate(obj, 'learningSince', path, errors);
  }
  if (obj['assessment'] !== undefined) {
    const assessment = parseAssessment(obj['assessment'], at(path, 'assessment'), errors);
    if (assessment !== null) {
      topic.assessment = assessment;
    }
  }
  return topic;
}

function parseGradeComponent(
  value: unknown,
  path: string,
  errors: string[],
): GradeComponent | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  // `score` is null until the component is graded.
  const score = obj['score'] === null ? null : readNumber(obj, 'score', path, errors, 0, 100);
  return {
    id: readString(obj, 'id', path, errors),
    name: readString(obj, 'name', path, errors),
    weight: readNumber(obj, 'weight', path, errors, 0, 100),
    score,
  };
}

export function parseProject(value: unknown, path: string, errors: string[]): Project | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  return {
    id: readString(obj, 'id', path, errors),
    courseId: readString(obj, 'courseId', path, errors),
    title: readString(obj, 'title', path, errors),
    deadline: readDate(obj, 'deadline', path, errors),
    estimatedHours: readNumber(
      obj,
      'estimatedHours',
      path,
      errors,
      LIMITS.projectHours.min,
      LIMITS.projectHours.max,
    ),
    status: readOneOf(obj, 'status', path, errors, WORK_STATUSES),
  };
}

/** A course's grade weights must add up to 100 %. An empty list means "none entered yet". */
function checkWeights(components: GradeComponent[], path: string, errors: string[]): void {
  if (components.length === 0) {
    return;
  }
  const total = totalWeight(components);
  if (total !== 100) {
    errors.push(`${path}: weights add up to ${total}, expected 100`);
  }
}
