// The check of the saved timer length. The form's rules are tested through the page (focus.spec.ts).
import { parseLength } from './timer-length';

const custom = {
  focusMinutes: 40,
  shortBreakMinutes: 8,
  longBreakMinutes: 25,
  roundsBeforeLongBreak: 4,
};

describe('parseLength', () => {
  it('accepts what the app saves', () => {
    const saved = { length: 'custom', custom };
    expect(parseLength(saved)).toEqual({ ok: true, value: saved });
  });

  it.each([
    ['not an object', null],
    ['an unknown choice', { length: 'huge', custom }],
    ['no custom times', { length: 'custom' }],
    // 0 minutes would end every round at once.
    ['zero minutes', { length: 'custom', custom: { ...custom, focusMinutes: 0 } }],
    ['too long', { length: 'custom', custom: { ...custom, shortBreakMinutes: 61 } }],
    ['half minutes', { length: 'custom', custom: { ...custom, longBreakMinutes: 7.5 } }],
    ['text', { length: 'custom', custom: { ...custom, focusMinutes: '40' } }],
  ])('refuses %s', (_name, data) => {
    expect(parseLength(data).ok).toBe(false);
  });
});
