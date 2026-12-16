import { TestBed } from '@angular/core/testing';
import { AvailabilityStore } from './availability-store';
import { PAST_MIDNIGHT } from './availability-rules';

const SAVED_KEY = 'cramless.v1.availability';

function saved(): unknown {
  return JSON.parse(localStorage.getItem(SAVED_KEY) ?? 'null');
}

describe('AvailabilityStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts empty on a first visit', () => {
    const store = TestBed.inject(AvailabilityStore);

    expect(store.blocks()).toEqual([]);
    expect(store.busyDays()).toEqual([]);
    expect(store.calendar()).toEqual([]);
    expect(store.loadStatus).toBe('missing');
  });

  it('adds blocks, lists them in week order and saves each change', () => {
    const store = TestBed.inject(AvailabilityStore);

    expect(store.addBlock({ weekday: 'sat', start: '10:00', end: '14:00' })).toEqual({ ok: true });
    expect(store.addBlock({ weekday: 'tue', start: '18:00', end: '21:00' })).toEqual({ ok: true });

    expect(store.blocks().map((b) => b.weekday)).toEqual(['tue', 'sat']);
    expect(saved()).toMatchObject({ blocks: [{ weekday: 'sat' }, { weekday: 'tue' }] });
  });

  it('refuses an overlapping block and keeps the old one', () => {
    const store = TestBed.inject(AvailabilityStore);
    store.addBlock({ weekday: 'tue', start: '18:00', end: '21:00' });

    const result = store.addBlock({ weekday: 'tue', start: '20:00', end: '22:00' });

    expect(result).toEqual({ ok: false, problem: 'This overlaps Tuesday 18:00–21:00.' });
    expect(store.blocks()).toHaveLength(1);
  });

  it('refuses a block that runs past midnight', () => {
    const store = TestBed.inject(AvailabilityStore);

    const result = store.addBlock({ weekday: 'fri', start: '22:00', end: '01:00' });

    expect(result).toEqual({ ok: false, problem: PAST_MIDNIGHT });
    expect(store.blocks()).toEqual([]);
    expect(saved()).toBeNull(); // nothing was written
  });

  it('removes a block', () => {
    const store = TestBed.inject(AvailabilityStore);
    store.addBlock({ weekday: 'tue', start: '18:00', end: '21:00' });

    store.removeBlock(store.blocks()[0].id);

    expect(store.blocks()).toEqual([]);
  });

  it('adds busy days in date order, refuses the same day twice, and removes one', () => {
    const store = TestBed.inject(AvailabilityStore);
    store.addBusyDay({ date: '2026-12-31', reason: "New Year's Eve" });
    store.addBusyDay({ date: '2026-12-20' });

    expect(store.addBusyDay({ date: '2026-12-20' })).toEqual({
      ok: false,
      problem: 'This day is already on the list.',
    });
    expect(store.busyDays().map((d) => d.date)).toEqual(['2026-12-20', '2026-12-31']);

    store.removeBusyDay('2026-12-20');
    expect(store.busyDays().map((d) => d.date)).toEqual(['2026-12-31']);
  });

  it("replaces the university calendar without touching the user's own times", () => {
    const store = TestBed.inject(AvailabilityStore);
    store.addBlock({ weekday: 'sun', start: '10:00', end: '12:00' });

    store.setCalendar([
      { name: 'Winter break', kind: 'break', start: '2026-12-25', end: '2027-01-08' },
      { name: 'St. Clement of Ohrid', kind: 'holiday', start: '2026-12-08', end: '2026-12-08' },
    ]);

    expect(store.calendar().map((p) => p.name)).toEqual(['St. Clement of Ohrid', 'Winter break']);
    expect(store.blocks()).toHaveLength(1);
  });

  it('loads what was saved before', () => {
    localStorage.setItem(
      SAVED_KEY,
      JSON.stringify({
        blocks: [{ id: 'b1', weekday: 'mon', start: '09:00', end: '12:00' }],
        busyDays: [{ date: '2026-12-20' }],
        calendar: [],
      }),
    );

    const store = TestBed.inject(AvailabilityStore);

    expect(store.loadStatus).toBe('ok');
    expect(store.blocks()).toEqual([{ id: 'b1', weekday: 'mon', start: '09:00', end: '12:00' }]);
  });

  it('starts empty and reports why when the saved data is corrupt', () => {
    localStorage.setItem(
      SAVED_KEY,
      JSON.stringify({
        blocks: [{ id: 'b1', weekday: 'mon', start: '22:00', end: '01:00' }],
        busyDays: [],
        calendar: [],
      }),
    );

    const store = TestBed.inject(AvailabilityStore);

    expect(store.loadStatus).toBe('corrupt');
    expect(store.loadErrors).toEqual([
      "blocks[0]: end must be after start (a block can't run past midnight)",
    ]);
    expect(store.blocks()).toEqual([]);
  });

  it('sets, saves and removes the daily limit', () => {
    const store = TestBed.inject(AvailabilityStore);
    expect(store.dailyLimitHours()).toBeNull();

    store.setDailyLimit(3.5);
    expect(store.dailyLimitHours()).toBe(3.5);
    expect(saved()).toMatchObject({ dailyLimitHours: 3.5 });

    store.setDailyLimit(null);
    expect(store.dailyLimitHours()).toBeNull();
    // Left out, not saved as null, so the saved shape is the same as before the limit existed.
    expect(saved()).not.toHaveProperty('dailyLimitHours');
  });

  it('keeps the daily limit when everything is replaced, e.g. from a backup', () => {
    const store = TestBed.inject(AvailabilityStore);

    store.replaceAll({ blocks: [], busyDays: [], calendar: [], dailyLimitHours: 4 });
    expect(store.dailyLimitHours()).toBe(4);

    store.replaceAll({ blocks: [], busyDays: [], calendar: [] });
    expect(store.dailyLimitHours()).toBeNull();
  });
});
