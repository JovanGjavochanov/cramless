import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import presetFile from '../../../public/presets/uacs-cs-sem5.json';
import { routes } from '../app.routes';
import { CourseStore } from '../courses/course-store';
import { parsePresetOrThrow } from '../onboarding/onboarding-panel';
import { TYPING_PAUSE } from './articles-page';
import { WIKIPEDIA_API } from './wikipedia';

const ANSWER = {
  query: {
    pages: [
      {
        pageid: 1,
        index: 1,
        title: 'Angular',
        fullurl: 'https://en.wikipedia.org/wiki/Angular',
        description: 'Web framework',
        extract: 'Angular is a web framework.',
      },
    ],
  },
};

describe('ArticlesPage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(CourseStore).replaceAll(parsePresetOrThrow(presetFile).courses);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify(); // no request the test didn't expect
  });

  const open = (path: string) => harness.navigateByUrl(`/courses/${path}`);
  const page = () => harness.routeNativeElement as HTMLElement;
  const text = () => page().textContent?.replace(/\s+/g, ' ') ?? '';
  const status = () => page().querySelector('[role=status]')?.textContent;

  function type(value: string): void {
    const input = page().querySelector('input') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  /** Lets the waiting timers and promises run, then updates the page. */
  async function pass(ms = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
  }

  function request(search: string): TestRequest {
    return http.expectOne(
      (r) => r.url === WIKIPEDIA_API && r.params.get('gsrsearch') === search,
      `search for "${search}"`,
    );
  }

  it("searches for the topic's title when it opens, and shows the articles", async () => {
    await open('csci-3701/topics/ip-js/articles');
    expect(status()).toBe('Searching…');

    request('JavaScript basics').flush(ANSWER);
    await pass();

    expect(status()).toBe('1 article for "JavaScript basics".');
    const link = page().querySelector<HTMLAnchorElement>('article a');
    expect(link?.href).toBe('https://en.wikipedia.org/wiki/Angular');
    expect(text()).toContain('Angular is a web framework.');
  });

  it('waits until the typing pauses, and asks once', async () => {
    await open('csci-3701/topics/ip-js/articles');
    request('JavaScript basics').flush(ANSWER);
    await pass();

    type('sig');
    await pass(TYPING_PAUSE - 100);
    type('signals');
    await pass(TYPING_PAUSE - 100);
    http.expectNone(() => true);

    await pass(100);
    request('signals').flush({});
    await pass();
    expect(status()).toBe('Nothing found for "signals". Try fewer or other words.');
  });

  it('cancels an unanswered search when the text changes', async () => {
    await open('csci-3701/topics/ip-js/articles');
    const old = request('JavaScript basics');

    type('Angular');
    await pass(TYPING_PAUSE);

    expect(old.cancelled).toBe(true);
    request('Angular').flush(ANSWER);
    await pass();
    expect(status()).toBe('1 article for "Angular".');
  });

  it("doesn't search for a single letter", async () => {
    await open('csci-3701/topics/ip-js/articles');
    request('JavaScript basics').flush(ANSWER);
    type(' a ');
    await pass(TYPING_PAUSE);

    expect(status()).toBe('Type at least 2 letters to search.');
    expect(page().querySelector('article')).toBeNull();
  });

  it('says when the search failed, and tries again', async () => {
    await open('csci-3701/topics/ip-js/articles');
    request('JavaScript basics').error(new ProgressEvent('error'));
    await pass();
    expect(page().querySelector('[role=alert]')?.textContent).toContain("The search didn't work.");

    page().querySelector<HTMLButtonElement>('[role=alert] button')?.click();
    await pass();
    expect(document.activeElement).toBe(page().querySelector('input'));
    request('JavaScript basics').flush(ANSWER);
    await pass();
    expect(page().querySelector('[role=alert]')).toBeNull();
    expect(text()).toContain('Web framework');
  });

  it('treats an unreadable answer as a failed search', async () => {
    await open('csci-3701/topics/ip-js/articles');
    request('JavaScript basics').flush({ error: { code: 'ratelimited' } });
    await pass();
    expect(page().querySelector('[role=alert]')).not.toBeNull();
  });

  it('says when the topic does not exist, without searching', async () => {
    await open('csci-3701/topics/nope/articles');
    expect(text()).toContain("There's no topic with this address.");
  });
});
