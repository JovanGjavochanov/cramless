// Runtime check for a preset file and for the data saved in the browser.
// TypeScript types are erased at runtime and JSON.parse returns whatever is in
// the file, so data from outside the code is `unknown` until it has been checked
// here (Lecture 05: validate what you load).
//
// Each function below checks one kind of data as a whole. The checks of a single
// course, session or class are in the other parse files, and readers.ts explains
// how problems are collected.
//
// Pure TypeScript with no Angular imports, so it can be unit-tested on its own.
import { LIMITS } from '../core/limits';
import { Availability, ClassMeeting, Course, Preset, Project, StudySession } from '../core/models';
import { ParseResult } from '../core/parse-result';
import { parseCourse, parseProject } from './parse-course';
import {
  checkNoOverlaps,
  checkUniqueDates,
  parseAvailabilityBlock,
  parseBusyDay,
  parseCalendarPeriod,
  parseClassMeeting,
} from './parse-schedule';
import { parseSession } from './parse-session';
import { asObject, checkUniqueIds, readList, readNumber, readString } from './readers';

// Minesweeper checks the dates of its saved games with this one.
export { isIsoDate } from './formats';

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
