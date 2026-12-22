// The timer service, the relax-zone guard and the two pages, with the clock
// moved by hand: `now` is the time in ms the app sees.
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { CLOCK, TimerService } from './timer-service';

const MIN = 60_000;

describe('focus timer and relax zone', () => {
  let now: number;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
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
    expect(text()).toContain('The relax zone opens during a running break.');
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
    expect(text()).toContain('Break time left: 05:00');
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
    expect(text()).not.toContain('Break time left');
    expect(cells()[40].getAttribute('aria-label')).toContain('no mines around'); // still the same game

    press('Beginner'); // any new board
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/focus');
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
});
