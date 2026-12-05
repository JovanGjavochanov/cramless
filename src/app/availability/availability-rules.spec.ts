import { AvailabilityBlock, Weekday } from '../core/models';
import {
  blockMinutes,
  blockProblem,
  blocksOverlap,
  busyDayProblem,
  describeBlock,
  PAST_MIDNIGHT,
  sortBlocks,
} from './availability-rules';

function block(weekday: Weekday, start: string, end: string): Omit<AvailabilityBlock, 'id'> {
  return { weekday, start, end };
}

describe('blocksOverlap', () => {
  it.each([
    ['one inside the other', block('tue', '16:00', '20:00'), block('tue', '17:00', '18:00')],
    ['partly', block('tue', '16:00', '18:00'), block('tue', '17:30', '19:00')],
    ['exactly the same', block('tue', '16:00', '18:00'), block('tue', '16:00', '18:00')],
  ])('finds an overlap: %s', (_, a, b) => {
    expect(blocksOverlap(a, b)).toBe(true);
    expect(blocksOverlap(b, a)).toBe(true); // the order doesn't matter
  });

  it('lets blocks touch: one may start when the other ends', () => {
    expect(blocksOverlap(block('tue', '16:00', '18:00'), block('tue', '18:00', '20:00'))).toBe(
      false,
    );
  });

  it('never finds an overlap between different days', () => {
    expect(blocksOverlap(block('tue', '16:00', '18:00'), block('wed', '16:00', '18:00'))).toBe(
      false,
    );
  });

  it('compares 09:00 and 10:00 as times (zero-padded text sorts correctly)', () => {
    expect(blocksOverlap(block('mon', '09:00', '10:00'), block('mon', '09:30', '11:00'))).toBe(
      true,
    );
  });
});

describe('blockProblem', () => {
  const week = [block('tue', '16:00', '18:00'), block('sat', '10:00', '14:00')];

  it('accepts a block that fits', () => {
    expect(blockProblem(block('tue', '18:00', '20:00'), week)).toBeNull();
  });

  it.each([
    ['ends before it starts (past midnight)', block('fri', '22:00', '01:00')],
    ['ends when it starts (empty)', block('fri', '22:00', '22:00')],
  ])('rejects a block that %s', (_, bad) => {
    expect(blockProblem(bad, [])).toBe(PAST_MIDNIGHT);
  });

  it('names the block it overlaps', () => {
    expect(blockProblem(block('sat', '13:00', '15:00'), week)).toBe(
      'This overlaps Saturday 10:00–14:00.',
    );
  });
});

describe('busyDayProblem', () => {
  it('rejects a date that is already listed, and accepts a new one', () => {
    const days = [{ date: '2026-12-20', reason: 'Family lunch' }];

    expect(busyDayProblem('2026-12-20', days)).toBe('This day is already on the list.');
    expect(busyDayProblem('2026-12-21', days)).toBeNull();
  });
});

describe('sortBlocks', () => {
  it('orders by weekday (Monday first), then by start, without changing the input', () => {
    const blocks = [
      block('sun', '10:00', '12:00'),
      block('mon', '18:00', '20:00'),
      block('mon', '09:00', '10:00'),
    ];

    expect(sortBlocks(blocks).map(describeBlock)).toEqual([
      'Monday 09:00–10:00',
      'Monday 18:00–20:00',
      'Sunday 10:00–12:00',
    ]);
    expect(blocks[0].weekday).toBe('sun');
  });
});

describe('blockMinutes', () => {
  it.each([
    [block('tue', '16:00', '18:00'), 120],
    [block('tue', '16:00', '18:30'), 150],
    [block('sun', '09:45', '10:15'), 30],
  ])('%j lasts %i minutes', (b, minutes) => {
    expect(blockMinutes(b)).toBe(minutes);
  });
});
