// Runtime check for a preset file. TypeScript types are erased at runtime and
// JSON.parse returns whatever is in the file, so data from outside the code is
// `unknown` until it has been checked here (Lecture 05: validate what you load).
//
// How it works: every reader checks one value, and on a problem it records a
// message with the path ("courses[2].topics[0].estimatedHours: ...") and
// returns a placeholder, so the check can go on and report every problem at
// once. parsePreset only returns the value when there were no problems, so a
// placeholder never reaches the app.
//
// Pure TypeScript with no Angular imports, so it can be unit-tested on its own.

import {
  Availability,
  AvailabilityBlock,
  BusyDay,
  CalendarPeriod,
  CalendarPeriodKind,
  ClassKind,
  ClassMeeting,
  Course,
  Exam,
  GradeComponent,
  IsoDate,
  LocalTime,
  Preset,
  Project,
  Rating,
  SelfAssessment,
  SessionStatus,
  SessionTarget,
  StudySession,
  Topic,
  WorkStatus,
} from '../core/models';
import { blocksOverlap, describeBlock, WEEKDAYS } from '../availability/availability-rules';
import { LIMITS, SEMESTERS } from '../core/limits';
import { totalWeight } from '../grades/grades';
import { ParseResult } from '../core/parse-result';

type JsonObject = Record<string, unknown>;

const RATINGS: readonly Rating[] = [1, 2, 3, 4, 5];
const WORK_STATUSES: readonly WorkStatus[] = ['not-started', 'learning', 'confident'];
const CLASS_KINDS: readonly ClassKind[] = ['lecture', 'exercises'];
const SESSION_STATUSES: readonly SessionStatus[] = ['planned', 'done', 'missed'];
const TARGET_KINDS: readonly SessionTarget['kind'][] = ['topic', 'project', 'review'];
const PERIOD_KINDS: readonly CalendarPeriodKind[] = [
  'holiday',
  'break',
  'reading-week',
  'exam-period',
];

export function parsePreset(data: unknown): ParseResult<Preset> {
  const errors: string[] = [];
  const root = asObject(data, 'preset', errors);
  if (root === null) {
    return { ok: false, errors };
  }

  if (root['version'] !== 1) {
    errors.push('version: expected 1');
  }

  const preset: Preset = {
    version: 1,
    name: readString(root, 'name', '', errors),
    courses: readList(root, 'courses', '', errors, parseCourse),
    projects: readList(root, 'projects', '', errors, parseProject),
    timetable: readList(root, 'timetable', '', errors, parseClassMeeting),
    calendar: readList(root, 'calendar', '', errors, parseCalendarPeriod),
  };

  checkReferences(preset, errors);

  return errors.length === 0 ? { ok: true, value: preset } : { ok: false, errors };
}

/** Checks a list of courses on its own, e.g. the courses saved in localStorage. */
export function parseCourses(data: unknown): ParseResult<Course[]> {
  const errors: string[] = [];
  // readList reads a field of an object, so wrap the list in one. That also
  // makes the error paths read "courses[0].name", the same as in a preset.
  const courses = readList({ courses: data }, 'courses', '', errors, parseCourse);
  checkUniqueIds(courses, 'courses', errors);
  return errors.length === 0 ? { ok: true, value: courses } : { ok: false, errors };
}

/** Checks a saved list of projects (what ProjectStore keeps in storage). */
export function parseProjects(data: unknown): ParseResult<Project[]> {
  const errors: string[] = [];
  const projects = readList({ projects: data }, 'projects', '', errors, parseProject);
  checkUniqueIds(projects, 'projects', errors);
  return errors.length === 0 ? { ok: true, value: projects } : { ok: false, errors };
}

/** Checks the saved timetable (what TimetableStore keeps in storage). */
export function parseTimetable(data: unknown): ParseResult<ClassMeeting[]> {
  const errors: string[] = [];
  const timetable = readList({ timetable: data }, 'timetable', '', errors, parseClassMeeting);
  return errors.length === 0 ? { ok: true, value: timetable } : { ok: false, errors };
}

/** Checks saved availability, the same way. */
export function parseAvailability(data: unknown): ParseResult<Availability> {
  const errors: string[] = [];
  const root = asObject(data, 'availability', errors);
  if (root === null) {
    return { ok: false, errors };
  }
  const availability: Availability = {
    blocks: readList(root, 'blocks', '', errors, parseAvailabilityBlock),
    busyDays: readList(root, 'busyDays', '', errors, parseBusyDay),
    calendar: readList(root, 'calendar', '', errors, parseCalendarPeriod),
  };
  // Optional: availability saved before Dec 16 has no daily limit, and that's valid.
  if (root['dailyLimitHours'] !== undefined) {
    const { min, max } = LIMITS.dailyLimitHours;
    availability.dailyLimitHours = readNumber(root, 'dailyLimitHours', '', errors, min, max);
  }
  checkUniqueIds(availability.blocks, 'blocks', errors);
  checkNoOverlaps(availability.blocks, errors);
  checkUniqueDates(availability.busyDays, errors);
  return errors.length === 0 ? { ok: true, value: availability } : { ok: false, errors };
}

/** Checks the saved plan (what PlanStore keeps): its sessions, with what was done or missed. */
export function parseSessions(data: unknown): ParseResult<StudySession[]> {
  const errors: string[] = [];
  const sessions = readList({ sessions: data }, 'sessions', '', errors, parseSession);
  checkUniqueIds(sessions, 'sessions', errors);
  return errors.length === 0 ? { ok: true, value: sessions } : { ok: false, errors };
}

// ---------------------------------------------------------------- formats

const DATE_FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_FORMAT = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "YYYY-MM-DD" and a day that exists: "2027-02-30" fails, "2028-02-29" passes. */
export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string') {
    return false;
  }
  const match = DATE_FORMAT.exec(value);
  if (match === null) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** "HH:MM" on a 24-hour clock, from "00:00" to "23:59". */
export function isLocalTime(value: unknown): value is LocalTime {
  return typeof value === 'string' && TIME_FORMAT.test(value);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

// ---------------------------------------------------------------- readers

function at(path: string, key: string): string {
  return path === '' ? key : `${path}.${key}`;
}

function asObject(value: unknown, path: string, errors: string[]): JsonObject | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    // Safe: we just checked it's a plain object, and every field is read as unknown.
    return value as JsonObject;
  }
  errors.push(`${path}: expected an object`);
  return null;
}

function readString(obj: JsonObject, key: string, path: string, errors: string[]): string {
  const value = obj[key];
  if (typeof value === 'string' && value.trim() !== '') {
    return value;
  }
  errors.push(`${at(path, key)}: expected a non-empty string`);
  return '';
}

function readNumber(
  obj: JsonObject,
  key: string,
  path: string,
  errors: string[],
  min: number,
  max: number,
): number {
  const value = obj[key];
  if (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max) {
    return value;
  }
  errors.push(`${at(path, key)}: expected a number from ${min} to ${max}`);
  return min;
}

/** A value from a fixed list, e.g. a weekday or a status. */
function readOneOf<T extends string | number>(
  obj: JsonObject,
  key: string,
  path: string,
  errors: string[],
  allowed: readonly T[],
): T {
  const value = obj[key];
  const match = allowed.find((option) => option === value);
  if (match !== undefined) {
    return match;
  }
  errors.push(`${at(path, key)}: expected one of ${allowed.join(', ')}`);
  return allowed[0];
}

function readDate(obj: JsonObject, key: string, path: string, errors: string[]): IsoDate {
  const value = obj[key];
  if (isIsoDate(value)) {
    return value;
  }
  errors.push(`${at(path, key)}: expected a date like "2027-01-18"`);
  return '';
}

function readTime(obj: JsonObject, key: string, path: string, errors: string[]): LocalTime {
  const value = obj[key];
  if (isLocalTime(value)) {
    return value;
  }
  errors.push(`${at(path, key)}: expected a time like "16:00"`);
  return '';
}

/** A list where every item is checked by `parseItem`; items that aren't objects are left out. */
function readList<T>(
  obj: JsonObject,
  key: string,
  path: string,
  errors: string[],
  parseItem: (value: unknown, path: string, errors: string[]) => T | null,
): T[] {
  const value = obj[key];
  if (!Array.isArray(value)) {
    errors.push(`${at(path, key)}: expected a list`);
    return [];
  }
  return value
    .map((item, index) => parseItem(item, `${at(path, key)}[${index}]`, errors))
    .filter((item) => item !== null);
}

// ---------------------------------------------------------------- domain objects

function parseCourse(value: unknown, path: string, errors: string[]): Course | null {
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

function parseProject(value: unknown, path: string, errors: string[]): Project | null {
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

function parseSession(value: unknown, path: string, errors: string[]): StudySession | null {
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

function parseClassMeeting(value: unknown, path: string, errors: string[]): ClassMeeting | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const meeting: ClassMeeting = {
    courseId: readString(obj, 'courseId', path, errors),
    kind: readOneOf(obj, 'kind', path, errors, CLASS_KINDS),
    weekday: readOneOf(obj, 'weekday', path, errors, WEEKDAYS),
    start: readTime(obj, 'start', path, errors),
    end: readTime(obj, 'end', path, errors),
  };
  checkTimeOrder(meeting, path, errors);
  return meeting;
}

function parseAvailabilityBlock(
  value: unknown,
  path: string,
  errors: string[],
): AvailabilityBlock | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const block: AvailabilityBlock = {
    id: readString(obj, 'id', path, errors),
    weekday: readOneOf(obj, 'weekday', path, errors, WEEKDAYS),
    start: readTime(obj, 'start', path, errors),
    end: readTime(obj, 'end', path, errors),
  };
  checkTimeOrder(block, path, errors);
  return block;
}

function parseBusyDay(value: unknown, path: string, errors: string[]): BusyDay | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const day: BusyDay = { date: readDate(obj, 'date', path, errors) };
  // Optional: only read it when it's there.
  if (obj['reason'] !== undefined) {
    day.reason = readString(obj, 'reason', path, errors);
  }
  return day;
}

function parseCalendarPeriod(
  value: unknown,
  path: string,
  errors: string[],
): CalendarPeriod | null {
  const obj = asObject(value, path, errors);
  if (obj === null) {
    return null;
  }
  const period: CalendarPeriod = {
    name: readString(obj, 'name', path, errors),
    kind: readOneOf(obj, 'kind', path, errors, PERIOD_KINDS),
    start: readDate(obj, 'start', path, errors),
    end: readDate(obj, 'end', path, errors),
  };
  // "YYYY-MM-DD" strings sort like the dates they stand for, so `<` compares
  // them correctly. A one-day period has start === end.
  if (period.start !== '' && period.end !== '' && period.end < period.start) {
    errors.push(`${path}: end is before start`);
  }
  return period;
}

// ---------------------------------------------------------------- rules across fields

function checkTimeOrder(
  block: { start: LocalTime; end: LocalTime },
  path: string,
  errors: string[],
): void {
  // Same trick as dates: zero-padded "HH:MM" strings compare correctly.
  // `<=` also rejects an empty block (start === end).
  if (block.start !== '' && block.end !== '' && block.end <= block.start) {
    errors.push(`${path}: end must be after start (a block can't run past midnight)`);
  }
}

/** Two free blocks on the same day can't overlap, or the planner would count that time twice. */
function checkNoOverlaps(blocks: AvailabilityBlock[], errors: string[]): void {
  blocks.forEach((block, index) => {
    // Compare each pair once: only with the blocks after this one.
    blocks.slice(index + 1).forEach((other, offset) => {
      if (blocksOverlap(block, other)) {
        errors.push(
          `blocks[${index}] and blocks[${index + 1 + offset}] overlap (${describeBlock(block)}, ${describeBlock(other)})`,
        );
      }
    });
  });
}

function checkUniqueDates(days: BusyDay[], errors: string[]): void {
  const seen = new Set<string>();
  for (const { date } of days) {
    if (seen.has(date)) {
      errors.push(`busyDays: "${date}" is listed twice`);
    }
    seen.add(date);
  }
}

function checkUniqueIds(items: { id: string }[], path: string, errors: string[]): void {
  const seen = new Set<string>();
  for (const { id } of items) {
    if (seen.has(id)) {
      errors.push(`${path}: duplicate id "${id}"`);
    }
    seen.add(id);
  }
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

/** Projects and classes must point at a course that is in the file. */
function checkReferences(preset: Preset, errors: string[]): void {
  checkUniqueIds(preset.courses, 'courses', errors);
  checkUniqueIds(preset.projects, 'projects', errors);

  const courseIds = new Set(preset.courses.map((course) => course.id));
  preset.projects.forEach((project, index) => {
    if (!courseIds.has(project.courseId)) {
      errors.push(`projects[${index}].courseId: no course with id "${project.courseId}"`);
    }
  });
  preset.timetable.forEach((meeting, index) => {
    if (!courseIds.has(meeting.courseId)) {
      errors.push(`timetable[${index}].courseId: no course with id "${meeting.courseId}"`);
    }
  });
}
