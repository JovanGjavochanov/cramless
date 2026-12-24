import { TestBed } from '@angular/core/testing';
import presetFile from '../../../public/presets/uacs-cs-sem5.json';
import { AvailabilityStore } from '../availability/availability-store';
import { Preset } from '../core/models';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';
import { parsePreset } from '../data/parse-preset';
import { MinesweeperStore } from '../focus/minesweeper/minesweeper-store';
import { TimerService } from '../focus/timer-service';
import { MusicStore } from '../music/music-store';
import { PlanStore } from '../plan/plan-store';
import { ProjectStore } from '../projects/project-store';
import { TimetableStore } from '../timetable/timetable-store';
import { BackupService } from './backup';

function preset(): Preset {
  const result = parsePreset(presetFile);
  if (!result.ok) {
    throw new Error(result.errors.join('\n'));
  }
  return result.value;
}

describe('BackupService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [{ provide: TODAY, useValue: '2026-12-14' }] });
  });

  /** The preset with one exam date, a free Monday evening and a daily limit, so a plan exists. */
  function seed(): void {
    const { courses, projects, calendar, timetable } = preset();
    TestBed.inject(CourseStore).replaceAll(
      courses.map((c) =>
        c.id === 'csci-3401' ? { ...c, exam: { date: '2027-01-20', start: '09:00' } } : c,
      ),
    );
    TestBed.inject(ProjectStore).replaceAll(projects);
    TestBed.inject(TimetableStore).replaceAll(timetable);
    const availability = TestBed.inject(AvailabilityStore);
    availability.setCalendar(calendar);
    availability.addBlock({ weekday: 'mon', start: '18:00', end: '20:00' });
    availability.setDailyLimit(4);
    TestBed.inject(MusicStore).add({ kind: 'video', id: 'jfKfPfyJRdk', name: 'A' });
    TestBed.inject(TimerService).useCustom({
      focusMinutes: 40,
      shortBreakMinutes: 8,
      longBreakMinutes: 20,
      roundsBeforeLongBreak: 4,
    });
  }

  it('collects everything, and leaves out a plan that was never marked', () => {
    seed();

    const backup = TestBed.inject(BackupService).current();

    expect(backup.name).toBe('Cramless backup, 2026-12-14');
    expect(backup.courses).toHaveLength(5);
    expect(backup.projects).toHaveLength(preset().projects.length);
    expect(backup.timetable).toEqual(preset().timetable);
    expect(backup.availability?.blocks).toMatchObject([{ weekday: 'mon', start: '18:00' }]);
    expect(backup.availability?.dailyLimitHours).toBe(4);
    expect(backup.sessions).toEqual([]);
    expect(backup.music).toEqual([{ kind: 'video', id: 'jfKfPfyJRdk', name: 'A' }]);
    expect(backup.timer).toMatchObject({ length: 'custom', custom: { focusMinutes: 40 } });
  });

  it('includes the plan once a session is marked', () => {
    seed();
    const plan = TestBed.inject(PlanStore);
    plan.mark(plan.plan().sessions[0].id, 'missed');

    const backup = TestBed.inject(BackupService).current();

    expect(backup.sessions?.[0].status).toBe('missed');
  });

  it('includes a plan that only has a pinned session', () => {
    seed();
    const plan = TestBed.inject(PlanStore);
    plan.togglePin(plan.plan().sessions[0].id);

    const backup = TestBed.inject(BackupService).current();

    expect(backup.sessions?.filter((s) => s.pinned)).toHaveLength(1);
  });

  it('restores a backup into a fresh browser exactly, marks included', () => {
    seed();
    const plan = TestBed.inject(PlanStore);
    plan.mark(plan.plan().sessions[0].id, 'done');
    const backup = TestBed.inject(BackupService).current();

    // A new browser: empty storage, new stores.
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: TODAY, useValue: '2026-12-14' }] });
    expect(TestBed.inject(BackupService).restore(backup)).toBe(true);

    expect(TestBed.inject(BackupService).current()).toEqual(backup);
    expect(TestBed.inject(PlanStore).plan().sessions[0].status).toBe('done');
    expect(TestBed.inject(MusicStore).isSaved('jfKfPfyJRdk')).toBe(true);
    expect(TestBed.inject(TimerService).settings().focusMinutes).toBe(40);
  });

  it('keeps the free time, music and timer when a file without them is restored', () => {
    seed();

    TestBed.inject(BackupService).restore(preset());

    expect(TestBed.inject(AvailabilityStore).blocks()).toHaveLength(1);
    expect(TestBed.inject(MusicStore).saved()).toHaveLength(1);
    expect(TestBed.inject(TimerService).length()).toBe('custom');
    expect(
      TestBed.inject(CourseStore)
        .courses()
        .every((c) => c.exam === null),
    ).toBe(true);
  });

  it.each(['timetable', 'music', 'timer-length'])(
    'reports it when only the %s could not be saved',
    (part) => {
      seed();
      const backup = TestBed.inject(BackupService).current();
      const setItem = Storage.prototype.setItem;
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
        this: Storage,
        key: string,
        value: string,
      ) {
        if (key.endsWith(part)) {
          throw new DOMException('full', 'QuotaExceededError');
        }
        setItem.call(this, key, value);
      });
      onTestFinished(() => void vi.restoreAllMocks());

      expect(TestBed.inject(BackupService).restore(backup)).toBe(false);
    },
  );

  it('deletes everything, so the next visit is a first run', () => {
    seed();
    TestBed.inject(MinesweeperStore).updateSettings({ level: 'expert' });

    TestBed.inject(TimerService).useLength('long');
    TestBed.inject(MusicStore).add({ kind: 'video', id: 'jfKfPfyJRdk', name: 'A' });

    TestBed.inject(BackupService).deleteAll();

    expect(TestBed.inject(CourseStore).courses()).toEqual([]);
    expect(TestBed.inject(ProjectStore).projects()).toEqual([]);
    expect(TestBed.inject(TimetableStore).classes()).toEqual([]);
    expect(TestBed.inject(AvailabilityStore).blocks()).toEqual([]);
    expect(TestBed.inject(PlanStore).plan().sessions).toEqual([]);
    expect(TestBed.inject(MinesweeperStore).settings().level).toBe('beginner');
    expect(TestBed.inject(TimerService).length()).toBe('short');
    expect(TestBed.inject(MusicStore).saved()).toEqual([]);
    expect(JSON.parse(localStorage.getItem('cramless.v1.courses') ?? 'null')).toEqual([]);
  });
});
