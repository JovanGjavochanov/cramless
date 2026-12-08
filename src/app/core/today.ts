// "Today" as the app's date string, behind an injection token so that tests
// (and the planner) get a fixed date instead of reading the clock themselves.
import { InjectionToken } from '@angular/core';
import { IsoDate } from './models';

/** The local calendar date of `moment`, e.g. "2026-12-08". Local, not UTC: at 00:30 in Skopje it's already tomorrow. */
export function toIsoDate(moment: Date): IsoDate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

/**
 * Today's date, read once when first injected. If the tab stays open past
 * midnight it's a day behind until the page is reloaded; fine for now.
 */
export const TODAY = new InjectionToken<IsoDate>('TODAY', {
  factory: () => toIsoDate(new Date()),
});
