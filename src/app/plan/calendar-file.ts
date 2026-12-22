// The plan as an .ics file (iCalendar, RFC 5545), which Google Calendar, Outlook
// and phone calendars can import. Pure functions, so the format is tested alone.
//
// Times are written without a time zone ("floating"): 18:00 in the plan is
// 18:00 in the calendar, the same rule as everywhere else in the app.
import { IsoDate, LocalTime } from '../core/models';

export interface CalendarEvent {
  /** Stable for the same event, so importing again can update it instead of adding a copy. */
  id: string;
  title: string;
  description: string;
  date: IsoDate;
  start: LocalTime;
  /** Null when the end isn't known, like an exam's. */
  end: LocalTime | null;
}

/** The text of the file. `now` is when it was made; the format requires it on every event. */
export function toCalendarFile(events: readonly CalendarEvent[], now: Date): string {
  // "2026-12-22T10:30:00.000Z" → "20261222T103000Z"
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cramless//Study plan//EN',
    ...events.flatMap((event) => [
      'BEGIN:VEVENT',
      `UID:${escapeText(event.id)}@cramless`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${dateTime(event.date, event.start)}`,
      ...(event.end === null ? [] : [`DTEND:${dateTime(event.date, event.end)}`]),
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  // The format wants Windows line ends, also after the last line.
  return lines.map((line) => `${foldLine(line)}\r\n`).join('');
}

/** "2026-12-22" and "18:00" → "20261222T180000". */
function dateTime(date: IsoDate, time: LocalTime): string {
  return `${date.replaceAll('-', '')}T${time.replace(':', '')}00`;
}

/** Backslashes, commas, semicolons and line breaks have a meaning in the format. */
function escapeText(text: string): string {
  return text.replace(/[\\,;]/g, '\\$&').replace(/\r?\n/g, '\\n');
}

/**
 * Lines may be at most 75 bytes; a longer one continues on the next line after
 * a space. Counted in bytes, since a Cyrillic letter takes two.
 */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      folded += '\r\n ';
      bytes = 1; // the space counts too
    }
    folded += char;
    bytes += size;
  }
  return folded;
}
