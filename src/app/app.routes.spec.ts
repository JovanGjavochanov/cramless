import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import presetFile from '../../public/presets/uacs-cs-sem5.json';
import { routes } from './app.routes';
import { CourseStore } from './courses/course-store';
import { parsePreset } from './data/parse-preset';

describe('routes', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      // The same router setup as app.config.ts.
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
    harness = await RouterTestingHarness.create();
  });

  function heading(): string | undefined {
    return (harness.routeNativeElement as HTMLElement).querySelector('h1')?.textContent?.trim();
  }

  it.each([
    ['/', 'Today', 'Today · Cramless'],
    ['/courses', 'Courses', 'Courses · Cramless'],
    ['/availability', 'Availability', 'Availability · Cramless'],
    ['/settings', 'Settings', 'Settings · Cramless'],
  ])('%s shows the %s page and sets the tab title', async (url, expectedHeading, expectedTitle) => {
    await harness.navigateByUrl(url);

    expect(heading()).toBe(expectedHeading);
    expect(TestBed.inject(Title).getTitle()).toBe(expectedTitle);
  });

  it.each(['/nope', '/courses/a/b', '/settings/extra'])('%s shows the not found page', async (url) => {
    await harness.navigateByUrl(url);

    expect(heading()).toBe('Page not found');
  });

  it('passes the :id from the URL to the course page', async () => {
    const preset = parsePreset(presetFile);
    if (!preset.ok) {
      throw new Error(preset.errors.join('\n'));
    }
    TestBed.inject(CourseStore).replaceAll(preset.value.courses);

    await harness.navigateByUrl('/courses/csci-3511');

    expect(heading()).toBe('CSCI-3511 Databases 2');
  });

  it('names the course in the tab title, which screen readers read first', async () => {
    const preset = parsePreset(presetFile);
    if (!preset.ok) {
      throw new Error(preset.errors.join('\n'));
    }
    TestBed.inject(CourseStore).replaceAll(preset.value.courses);

    await harness.navigateByUrl('/courses/csci-3511');
    expect(TestBed.inject(Title).getTitle()).toBe('CSCI-3511 Databases 2 · Cramless');

    await harness.navigateByUrl('/courses/nope');
    expect(TestBed.inject(Title).getTitle()).toBe('Course not found · Cramless');
  });

  it('shows the topics and the grading of the course', async () => {
    const preset = parsePreset(presetFile);
    if (!preset.ok) {
      throw new Error(preset.errors.join('\n'));
    }
    TestBed.inject(CourseStore).replaceAll(preset.value.courses);

    await harness.navigateByUrl('/courses/csci-3511');
    const page = harness.routeNativeElement as HTMLElement;

    expect(page.querySelectorAll('ul li.topic-row')).toHaveLength(
      preset.value.courses[1].topics.length,
    );
    const rows = [...page.querySelectorAll('tbody tr')];
    expect(rows[0]?.textContent).toContain('Midterm');
    expect(rows[0]?.textContent).toContain('30%');
    // Not graded yet: the score field is empty, ready for a score.
    expect(rows[0]?.querySelector('input')?.value).toBe('');
  });

  it('says when a course has no published grading', async () => {
    const preset = parsePreset(presetFile);
    if (!preset.ok) {
      throw new Error(preset.errors.join('\n'));
    }
    TestBed.inject(CourseStore).replaceAll(preset.value.courses);

    await harness.navigateByUrl('/courses/csci-3401'); // Data Security: no grading yet

    expect(harness.routeNativeElement?.textContent).toContain(
      "The grading for this course hasn't been published yet.",
    );
  });

  it('says so when the course id is unknown', async () => {
    await harness.navigateByUrl('/courses/no-such-course');

    expect(heading()).toBe('Course not found');
  });
});
