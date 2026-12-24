// AXE on every page: the whole app (header, nav, main, footer) is rendered at each
// address, with the preset's courses, stand-in exam dates and free time, and axe-core
// checks the document against WCAG 2.x A and AA.
//
// Colour contrast is switched off here: jsdom doesn't lay out or paint, so AXE can't
// see real colours. Contrast is checked in the browser instead (both colour schemes).
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import axe from 'axe-core';
import presetFile from '../../public/presets/uacs-cs-sem5.json';
import { App } from './app';
import { routes } from './app.routes';
import { TODAY } from './core/today';
import { parsePreset } from './data/parse-preset';
import { TimerService } from './focus/timer-service';
import { STUDY_MUSIC } from './music/music';
import { MusicStore } from './music/music-store';

/** The preset with exam dates on three courses (the real ones aren't announced yet). */
function seedPreset(): void {
  const result = parsePreset(presetFile);
  if (!result.ok) {
    throw new Error(result.errors.join('\n'));
  }
  const exams: Record<string, string> = {
    'csci-3401': '2027-01-20',
    'csci-3511': '2026-12-19',
    'csci-3711': '2027-01-20',
  };
  const courses = result.value.courses.map((c) =>
    exams[c.id] ? { ...c, exam: { date: exams[c.id], start: '09:00' } } : c,
  );
  const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  localStorage.setItem('cramless.v1.courses', JSON.stringify(courses));
  localStorage.setItem('cramless.v1.timetable', JSON.stringify(result.value.timetable));
  localStorage.setItem('cramless.v1.projects', JSON.stringify(result.value.projects));
  localStorage.setItem(
    'cramless.v1.availability',
    JSON.stringify({
      blocks: weekdays.map((weekday, i) => ({
        id: `b${i}`,
        weekday,
        start: '18:00',
        end: '22:00',
      })),
      busyDays: [{ id: 'busy1', date: '2026-12-24', note: 'Stand-in' }],
      calendar: [],
    }),
  );
}

/** AXE's findings as short lines, so a failure says what and where. */
async function violations(): Promise<string[]> {
  const result = await axe.run(document, {
    iframes: false, // the music player's content is Spotify's or YouTube's, not ours
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return result.violations.flatMap((v) =>
    v.nodes.map((node) => `${v.impact}: ${v.id} (${v.help}) at ${node.target.join(' ')}`),
  );
}

describe('Accessibility (axe-core)', () => {
  beforeEach(() => {
    localStorage.clear();
    // The test page isn't index.html, which sets <html lang="en">; copy that here.
    document.documentElement.lang = 'en';
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        // The onboarding panel loads the preset over HTTP; here nobody answers, so it
        // stays in its loading state, which gets checked too.
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TODAY, useValue: '2026-12-15' },
      ],
    });
  });

  /** Renders the app attached to the page (AXE checks the real document) at `url`. */
  async function open(url: string): Promise<void> {
    const fixture = TestBed.createComponent(App);
    document.body.append(fixture.nativeElement as HTMLElement);
    onTestFinished(() => (fixture.nativeElement as HTMLElement).remove());
    await TestBed.inject(Router).navigateByUrl(url);
    // tick(), not whenStable(): the onboarding panel's request is never answered here,
    // and whenStable would wait for it forever.
    TestBed.tick();
  }

  const pages = [
    '/',
    '/week',
    '/week?week=2026-12-07',
    '/courses',
    '/courses/new',
    '/courses/csci-3401',
    '/courses/csci-3701',
    '/courses/csci-3701/edit',
    '/courses/csci-3701/grading',
    '/courses/csci-3701/topics/new',
    '/courses/csci-3701/topics/ip-js/edit',
    '/courses/csci-3701/topics/ip-js/articles',
    '/courses/csci-3701/projects/new',
    '/courses/csci-3701/projects/ip-cramless/edit',
    '/availability',
    '/grades',
    '/timetable',
    '/focus',
    '/settings',
    '/no-such-page',
  ];

  for (const url of pages) {
    it(`finds nothing on ${url}`, async () => {
      seedPreset();
      await open(url);

      // The page itself rendered, not only the header: otherwise AXE would pass on nothing.
      expect(document.querySelector('main h1')).not.toBeNull();
      expect(await violations()).toEqual([]);
    });
  }

  it('finds nothing while a delete is being confirmed', async () => {
    seedPreset();
    await open('/courses/csci-3701/edit');
    document.querySelector<HTMLButtonElement>('app-confirm-delete button')?.click();
    TestBed.tick();

    expect(document.querySelector('[role="group"]')).not.toBeNull();
    expect(await violations()).toEqual([]);
  });

  it('finds nothing in the form for moving a session', async () => {
    seedPreset();
    await open('/week');
    document.querySelector<HTMLButtonElement>('button[aria-label^="Move:"]')?.click();
    TestBed.tick();

    expect(document.querySelector('app-move-form select')).not.toBeNull();
    expect(await violations()).toEqual([]);
  });

  it('finds nothing in the form for custom timer lengths', async () => {
    TestBed.inject(TimerService).useLength('custom');
    await open('/focus');

    expect(document.querySelector('#focus-minutes')).not.toBeNull();
    expect(await violations()).toEqual([]);
  });

  it('finds nothing in the open music player', async () => {
    seedPreset();
    TestBed.inject(MusicStore).add(STUDY_MUSIC[0]);
    TestBed.inject(MusicStore).play(STUDY_MUSIC[0]);
    await open('/focus');
    document.querySelector<HTMLButtonElement>('button[aria-controls="music-panel"]')?.click();
    await vi.waitFor(() => {
      TestBed.tick();
      expect(document.querySelector('app-music-panel iframe')).not.toBeNull();
    });
    expect(await violations()).toEqual([]);
  });

  it('finds nothing in the relax zone during a break', async () => {
    const timer = TestBed.inject(TimerService);
    timer.start();
    timer.skip(); // focus → a running break, so the guard lets us in
    await open('/relax');

    expect(document.querySelector('main h1')?.textContent).toBe('Relax zone');
    expect(await violations()).toEqual([]);
  });

  it('finds nothing on the first run, with no data', async () => {
    await open('/courses');

    expect(await violations()).toEqual([]);
  });
});
