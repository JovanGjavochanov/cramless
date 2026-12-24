// The timer service, the relax-zone guard and the two pages, with the clock
// moved by hand: `now` is the time in ms the app sees.
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { CLOCK, TimerService } from './timer-service';

const MIN = 60_000;

describe('focus timer and relax zone', () => {
  let now: number;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear(); // the chosen length is saved
    now = 0;
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: CLOCK, useValue: () => now }],
    });
    harness = await RouterTestingHarness.create();
  });

  function timer(): TimerService {
    return TestBed.inject(TimerService);
  }

  /** Moves the clock on and lets the timer notice, as its every-second tick would. */
  async function wait(minutes: number): Promise<void> {
    now += minutes * MIN;
    timer().tick();
    await harness.fixture.whenStable();
  }

  function text(): string {
    return (harness.routeNativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  }

  function press(name: string): void {
    const button = [...(harness.routeNativeElement as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === name,
    );
    if (!button) {
      throw new Error(`no button "${name}"`);
    }
    button.click();
  }

  it('keeps the relax zone shut during focus, sending the user to the timer', async () => {
    await harness.navigateByUrl('/relax');

    expect(TestBed.inject(Router).url).toBe('/focus');
    expect(text()).toContain('The relax zone opens during your breaks.');
  });

  it('runs a focus round on the page and opens the relax zone for the break', async () => {
    await harness.navigateByUrl('/focus');
    expect(text()).toContain('25:00');

    press('Start');
    await wait(10);
    expect(text()).toContain('15:00');
    expect(text()).toContain('Focus started: 25 minutes.');

    await wait(15);
    expect(text()).toContain('Short break');
    expect(text()).toContain('Short break: the relax zone is open.');

    await harness.navigateByUrl('/relax');
    expect(TestBed.inject(Router).url).toBe('/relax');
    expect(text()).toContain('Your break ends in 05:00');
  });

  it('closes the relax zone the moment the break ends, with no game begun', async () => {
    timer().start();
    timer().skip();
    await harness.navigateByUrl('/relax');
    expect(TestBed.inject(Router).url).toBe('/relax');
    expect(text()).toContain('Minesweeper');

    await wait(5);

    expect(TestBed.inject(Router).url).toBe('/focus');
    expect(text()).toContain('Ready: 25 minutes of focus. Press Start.');
    expect(text()).not.toContain('Minesweeper'); // the game ended with the break
  });

  it('lets a game that has begun finish after the break, but not a new one', async () => {
    timer().start();
    timer().skip();
    await harness.navigateByUrl('/relax');
    const cells = () =>
      (harness.routeNativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.cell');
    cells()[40].click();
    await harness.fixture.whenStable();

    await wait(5);

    expect(TestBed.inject(Router).url).toBe('/relax');
    expect(text()).toContain('Your break is over.');
    expect(text()).not.toContain('Your break ends in');
    expect(cells()[40].getAttribute('aria-label')).toContain('no mines around'); // still the same game

    press('Beginner'); // any new board
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/focus');
  });

  it('links to the daily puzzles in a new tab, only during the break', async () => {
    timer().start();
    timer().skip();
    await harness.navigateByUrl('/relax');
    const page = harness.routeNativeElement as HTMLElement;
    const links = [...page.querySelectorAll<HTMLAnchorElement>('app-daily-games a')];
    expect(links[0].href).toBe('https://www.nytimes.com/games/wordle/index.html');
    expect(links.every((a) => a.target === '_blank' && a.href.startsWith('https://'))).toBe(true);

    page.querySelectorAll<HTMLButtonElement>('.cell')[40].click(); // keeps the page open
    await wait(5);
    expect(page.querySelector('app-daily-games')).toBeNull();
  });

  it('keeps "Break over" in the tab title until the student is back from a puzzle', async () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    timer().start();
    timer().skip();
    await harness.navigateByUrl('/relax');

    await wait(5);
    expect(TestBed.inject(Title).getTitle()).toBe('Break over · Cramless');
    expect(TestBed.inject(Router).url).toBe('/relax');

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/focus');
    hidden.mockRestore();
  });

  it('shuts the relax zone when the break is paused', async () => {
    timer().start();
    timer().skip();
    timer().pause();

    await harness.navigateByUrl('/relax');

    expect(TestBed.inject(Router).url).toBe('/focus');
  });

  it('switches to 50/10 and starts over', async () => {
    timer().start();
    await harness.navigateByUrl('/focus');

    const long = (harness.routeNativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'input[value="long"]',
    );
    long?.click();
    await harness.fixture.whenStable();

    expect(timer().running()).toBe(false);
    expect(text()).toContain('50:00');
  });

  /** Picks "My own times" and types them in. */
  async function enterTimes(focus: string, shortBreak: string, longBreak: string): Promise<void> {
    const page = harness.routeNativeElement as HTMLElement;
    page.querySelector<HTMLInputElement>('input[value="custom"]')?.click();
    await harness.fixture.whenStable();
    for (const [id, value] of [
      ['focus-minutes', focus],
      ['break-minutes', shortBreak],
      ['long-break-minutes', longBreak],
    ]) {
      const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    press('Use these times');
    await harness.fixture.whenStable();
  }

  it("runs with the student's own times, and remembers them after a reload", async () => {
    await harness.navigateByUrl('/focus');
    await enterTimes('40', '8', '25');
    expect(text()).toContain('40:00');
    expect(text()).toContain('Ready: 40 minutes of focus.');

    press('Start');
    await wait(40);
    expect(text()).toContain('Short break');
    expect(text()).toContain('08:00');

    // Rounds 2 to 4; the break after the 4th is the long one.
    for (let round = 2; round <= 4; round++) {
      timer().skip(); // ends the break
      timer().start();
      await wait(40);
    }
    expect(text()).toContain('Long break');
    expect(text()).toContain('25:00');

    // A reload: new services, same storage.
    TestBed.resetTestingModule();
    expect(timer().length()).toBe('custom');
    expect(timer().settings().focusMinutes).toBe(40);
  });

  it.each([
    ['0', 'Enter from 1 to 180 minutes.'],
    ['181', 'Enter from 1 to 180 minutes.'],
    ['', 'Enter from 1 to 180 minutes.'],
    ['12.5', 'Enter whole minutes.'],
  ])('refuses "%s" minutes of focus', async (focus, message) => {
    await harness.navigateByUrl('/focus');
    await enterTimes(focus, '5', '15');

    expect(text()).toContain(message);
    expect(timer().settings().focusMinutes).toBe(25); // unchanged
  });
});
