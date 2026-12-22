import { CalendarEvent, toCalendarFile } from './calendar-file';

const NOW = new Date('2026-12-22T10:30:00.000Z');

function event(changes: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: 'session-1',
    title: 'Study: Ciphers',
    description: 'CSCI-3401 · Topic',
    date: '2026-12-23',
    start: '18:00',
    end: '19:00',
    ...changes,
  };
}

describe('toCalendarFile', () => {
  it('writes one event with local times and Windows line ends', () => {
    expect(toCalendarFile([event()], NOW).split('\r\n')).toEqual([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Cramless//Study plan//EN',
      'BEGIN:VEVENT',
      'UID:session-1@cramless',
      'DTSTAMP:20261222T103000Z',
      'DTSTART:20261223T180000',
      'DTEND:20261223T190000',
      'SUMMARY:Study: Ciphers',
      'DESCRIPTION:CSCI-3401 · Topic',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ]);
  });

  it('leaves the end out when it is not known', () => {
    expect(toCalendarFile([event({ end: null })], NOW)).not.toContain('DTEND');
  });

  it('escapes the characters that mean something in the format', () => {
    const text = toCalendarFile([event({ title: 'SQL; joins, keys \\ views\nand more' })], NOW);

    expect(text).toContain('SUMMARY:SQL\\; joins\\, keys \\\\ views\\nand more\r\n');
  });

  it('folds long lines at 75 bytes, without losing a letter', () => {
    const title = 'Архитектура и дизајн на софтверски системи, '.repeat(4).trim();
    const text = toCalendarFile([event({ title })], NOW);

    for (const line of text.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(text.replaceAll('\r\n ', '')).toContain(`SUMMARY:${title.replaceAll(',', '\\,')}`);
  });
});
