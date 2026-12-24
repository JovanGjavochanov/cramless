// Moves all of the user's data in and out of the stores at once: for the
// backup download, the import, and "delete everything" on the settings page.
import { inject, Service } from '@angular/core';
import { AvailabilityStore } from '../availability/availability-store';
import { Availability, Backup } from '../core/models';
import { ThemeStore } from '../core/theme-store';
import { CourseStore } from '../courses/course-store';
import { MinesweeperStore } from '../focus/minesweeper/minesweeper-store';
import { TimerService } from '../focus/timer-service';
import { MusicStore } from '../music/music-store';
import { PlanStore } from '../plan/plan-store';
import { ProjectStore } from '../projects/project-store';
import { TimetableStore } from '../timetable/timetable-store';

@Service()
export class BackupService {
  readonly #courses = inject(CourseStore);
  readonly #projects = inject(ProjectStore);
  readonly #availability = inject(AvailabilityStore);
  readonly #plan = inject(PlanStore);
  readonly #timetable = inject(TimetableStore);
  readonly #minesweeper = inject(MinesweeperStore);
  readonly #timer = inject(TimerService);
  readonly #music = inject(MusicStore);
  readonly #theme = inject(ThemeStore);

  /** The user's data as one backup: all but the Minesweeper data and the theme. */
  current(): Backup {
    const limit = this.#availability.dailyLimitHours();
    const availability: Availability = {
      blocks: this.#availability.blocks(),
      busyDays: this.#availability.busyDays(),
      calendar: this.#availability.calendar(),
      // Left out when there's no limit, like in the saved data.
      ...(limit === null ? {} : { dailyLimitHours: limit }),
    };
    return {
      version: 1,
      name: `Cramless backup, ${this.#plan.today}`,
      courses: this.#courses.courses(),
      projects: this.#projects.projects(),
      timetable: this.#timetable.classes(),
      calendar: availability.calendar,
      availability,
      // Only a plan the user marked or pinned something in; a fresh one is rebuilt anyway.
      sessions: this.#plan.plan().sessions.some((s) => s.status !== 'planned' || s.pinned)
        ? this.#plan.plan().sessions
        : [],
      music: [...this.#music.saved()],
      timer: this.#timer.saved(),
    };
  }

  /**
   * Replaces all data with the backup's. A preset file has no free time,
   * plan, music or timer: the plan starts fresh and the others stay as they are.
   * Returns false when the browser couldn't save all of it, so the page can say so.
   */
  restore(backup: Backup): boolean {
    this.#courses.replaceAll(backup.courses);
    this.#projects.replaceAll(backup.projects);
    this.#timetable.replaceAll(backup.timetable);
    if (backup.availability === undefined) {
      this.#availability.setCalendar(backup.calendar);
    } else {
      this.#availability.replaceAll(backup.availability);
    }
    this.#plan.replaceSessions(backup.sessions ?? []);
    const stores = [this.#courses, this.#projects, this.#timetable, this.#availability, this.#plan];
    // An older backup doesn't have these two. Each is saved before the results are combined.
    const musicSaved = backup.music === undefined || this.#music.replaceAll(backup.music);
    const timerSaved = backup.timer === undefined || this.#timer.restore(backup.timer);
    return musicSaved && timerSaved && !stores.some((store) => store.saveFailed());
  }

  /** Deletes everything, back to the first run. */
  deleteAll(): void {
    this.#courses.replaceAll([]);
    this.#projects.replaceAll([]);
    this.#timetable.replaceAll([]);
    this.#availability.replaceAll({ blocks: [], busyDays: [], calendar: [] });
    this.#plan.replaceSessions([]);
    this.#minesweeper.reset();
    this.#timer.reset();
    this.#music.reset();
    this.#theme.choose('system');
  }
}
