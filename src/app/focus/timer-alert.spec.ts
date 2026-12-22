// The sound itself can't be heard in a test; these check when it's asked for,
// and the tab's title. A stand-in for AudioContext counts the tones.
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { TimerAlert } from './timer-alert';
import { CLOCK, TimerService } from './timer-service';

const MIN = 60_000;

describe('TimerAlert', () => {
  let now: number;
  let tones: number;

  beforeEach(() => {
    now = 0;
    tones = 0;
    const node = () => ({ connect: (next: unknown) => next });
    class FakeAudio {
      currentTime = 0;
      destination = node();
      resume = () => Promise.resolve();
      createOscillator = () => ({ ...node(), frequency: {}, start: () => tones++, stop: vi.fn() });
      createGain = () => ({
        ...node(),
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      });
    }
    vi.stubGlobal('AudioContext', FakeAudio);
    TestBed.configureTestingModule({ providers: [{ provide: CLOCK, useValue: () => now }] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function finishFocus(): void {
    const timer = TestBed.inject(TimerService);
    timer.start();
    now += 25 * MIN;
    timer.tick();
  }

  it('sounds when a phase runs out, but not while it runs', () => {
    const timer = TestBed.inject(TimerService);
    timer.start();
    now += 24 * MIN;
    timer.tick();
    expect(tones).toBe(0);

    now += MIN;
    timer.tick();
    expect(tones).toBe(2);
  });

  it('is silent when the user ends the phase or turned the sound off', () => {
    const timer = TestBed.inject(TimerService);
    timer.start();
    timer.skip();
    expect(tones).toBe(0);

    TestBed.inject(TimerAlert).setSound(false);
    now += 5 * MIN;
    timer.tick();
    expect(timer.phase()).toBe('focus');
    expect(tones).toBe(0);
  });

  it("changes a hidden tab's title until the user comes back", () => {
    const title = TestBed.inject(Title);
    title.setTitle('Week · Cramless');
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

    finishFocus();
    expect(title.getTitle()).toBe('Time for a break · Cramless');

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(title.getTitle()).toBe('Week · Cramless');
  });

  it('leaves the title alone when the tab is visible', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const title = TestBed.inject(Title);
    title.setTitle('Focus · Cramless');

    finishFocus();

    expect(title.getTitle()).toBe('Focus · Cramless');
  });
});
