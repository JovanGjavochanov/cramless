// Domain types for Cramless. Types only, no logic: the stores, the planner and
// the preset validator all build on these.
//
// Dates and times are plain strings in a fixed format, not `Date` objects:
// - they survive JSON (localStorage, export/import) unchanged;
// - a local date like "2027-01-18" has no time zone, so it can't shift by a day.
// The aliases below only document the format; the runtime validator checks it.

import type { SavedLength } from '../focus/timer-length';
import type { Music } from '../music/music';

/** A local calendar date, "YYYY-MM-DD". */
export type IsoDate = string;

/** A local time of day on a 24-hour clock, "HH:MM". */
export type LocalTime = string;

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

/** A 1–5 rating from the self-assessment. */
export type Rating = 1 | 2 | 3 | 4 | 5;

/** "How well do I know this?" and "how hard is it for me?", both 1–5. */
export interface SelfAssessment {
  knowledge: Rating;
  difficulty: Rating;
}

export type WorkStatus = 'not-started' | 'learning' | 'confident';

export interface Topic {
  id: string;
  title: string;
  estimatedHours: number;
  status: WorkStatus;
  /**
   * The day the status changed to "learning", so the planner knows which done
   * sessions came before. Missing for a topic that was "learning" from the start.
   */
  learningSince?: IsoDate;
  /** Missing until the user rates the topic; the planner then uses the course's rating. */
  assessment?: SelfAssessment;
}

/** One graded part of a course, e.g. "Project", 40 %. */
export interface GradeComponent {
  id: string;
  name: string;
  /** Share of the final grade in percent. A course's weights add up to 100. */
  weight: number;
  /** The percentage achieved (0–100), or null while it isn't graded yet. */
  score: number | null;
}

export interface Exam {
  date: IsoDate;
  start: LocalTime;
}

export interface Course {
  id: string;
  /** The UACS course code, e.g. "CSCI-3701". */
  code: string;
  name: string;
  ects: number;
  /** Which semester of the studies it's in, 1–8. Missing when the user didn't say. */
  semester?: number;
  /**
   * How many hours a day the user wants to study this course, asked when the
   * course is added. The planner won't put more than this on one day.
   * This is the daily pace; a topic's `estimatedHours` is the total work.
   */
  hoursPerDay: number;
  /** Null when the exam date isn't announced yet. */
  exam: Exam | null;
  topics: Topic[];
  gradeComponents: GradeComponent[];
  assessment: SelfAssessment;
}

/** Work with its own deadline, separate from the exam (e.g. the Internet Programming project). */
export interface Project {
  id: string;
  courseId: string;
  title: string;
  deadline: IsoDate;
  estimatedHours: number;
  status: WorkStatus;
}

/** A free-time block that repeats every week, e.g. Tuesday 16:00–18:00. */
export interface AvailabilityBlock {
  id: string;
  weekday: Weekday;
  start: LocalTime;
  /** Must be after `start`: a block can't run past midnight. */
  end: LocalTime;
}

/** A one-off day the user can't study, e.g. a family event. */
export interface BusyDay {
  date: IsoDate;
  reason?: string;
}

/**
 * When the user can study: their weekly free blocks and one-off busy days,
 * plus the university's calendar (holidays, breaks, exam weeks), which comes
 * from the preset and isn't edited by hand.
 */
export interface Availability {
  blocks: AvailabilityBlock[];
  busyDays: BusyDay[];
  calendar: CalendarPeriod[];
  /**
   * The most hours to study on one day, all courses together (planner v2).
   * Optional, so availability saved before Dec 16 still reads; absent means no limit.
   */
  dailyLimitHours?: number;
}

export type CalendarPeriodKind = 'holiday' | 'break' | 'reading-week' | 'exam-period';

/** A dated period from the academic calendar, e.g. the winter break. */
export interface CalendarPeriod {
  name: string;
  kind: CalendarPeriodKind;
  start: IsoDate;
  /** Inclusive: a one-day holiday has `start === end`. */
  end: IsoDate;
}

export type ClassKind = 'lecture' | 'exercises';

/**
 * A weekly class from the university timetable. Only shown to the user: the
 * planner uses the free time they enter, which already leaves room for classes.
 */
export interface ClassMeeting {
  courseId: string;
  kind: ClassKind;
  weekday: Weekday;
  start: LocalTime;
  end: LocalTime;
}

/**
 * A ready-made starting point, e.g. "UACS CS, 5th semester": the courses,
 * timetable and academic calendar that are the same for everyone in a year.
 * Personal data (availability, scores, progress) is never part of a preset.
 */
export interface Preset {
  /** Bumped when the file's shape changes, so old files can be recognised. */
  version: 1;
  name: string;
  courses: Course[];
  projects: Project[];
  timetable: ClassMeeting[];
  calendar: CalendarPeriod[];
}

/**
 * A backup file: a preset plus the user's own data. The extra fields are
 * optional, so a preset file and an older backup are valid backups too.
 */
export interface Backup extends Preset {
  /** The weekly free time, busy days and calendar. Replaces `calendar` when present. */
  availability?: Availability;
  /** The saved plan, with what was marked done or missed. */
  sessions?: StudySession[];
  /** The saved music. */
  music?: Music[];
  /** The focus timer's length, with the user's own times. */
  timer?: SavedLength;
}

/**
 * What a study session works on. A discriminated union on `kind` (Lecture 04):
 * TypeScript only allows `topicId` after checking `kind === 'topic'`.
 */
export type SessionTarget =
  | { kind: 'topic'; courseId: string; topicId: string }
  | { kind: 'project'; projectId: string }
  /** A review of the whole course in the last days before its exam (planner v2). */
  | { kind: 'review'; courseId: string };

export type SessionStatus = 'planned' | 'done' | 'missed';

/** One block of study time in the generated plan. */
export interface StudySession {
  id: string;
  target: SessionTarget;
  date: IsoDate;
  start: LocalTime;
  minutes: number;
  status: SessionStatus;
  /** Fixed to its time by the user; re-planning must not move it. */
  pinned: boolean;
}
