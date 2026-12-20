import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes, withComponentInputBinding())],
    }).compileComponents();
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Renders the shell attached to the page (focus only works there) and returns go(url). */
  async function renderAttached() {
    const fixture = TestBed.createComponent(App);
    const el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
    onTestFinished(() => el.remove());

    async function go(url: string): Promise<void> {
      await TestBed.inject(Router).navigateByUrl(url);
      await fixture.whenStable();
    }
    await go('/'); // the first navigation, like the page load
    return { el, go };
  }

  it('shows the app name in the header', () => {
    expect(render().querySelector('header')?.textContent).toContain('Cramless');
  });

  it('renders routes inside a single main landmark', () => {
    const main = render().querySelectorAll('main');
    expect(main.length).toBe(1);
    expect(main[0].querySelector('router-outlet')).not.toBeNull();
  });

  it('has a skip link that targets the main content', () => {
    const el = render();
    const skip = el.querySelector<HTMLAnchorElement>('a.skip-link');
    expect(skip?.getAttribute('href')).toBe('#main');
    expect(el.querySelector('main')?.id).toBe('main');
  });

  it('skip link focuses the main content and stays on the same page', async () => {
    const { el, go } = await renderAttached();
    await go('/settings');
    el.querySelector<HTMLElement>('header a')?.focus(); // somewhere other than main

    // With <base href="/">, following "#main" for real would load "/#main", the Today
    // page. A cancelled click means the browser doesn't follow it.
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    el.querySelector('a.skip-link')?.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(el.querySelector('main'));
    expect(TestBed.inject(Router).url).toBe('/settings');
  });

  it('has a labelled main nav with a link to every page', () => {
    const nav = render().querySelector('nav[aria-label="Main"]');
    const links = [...(nav?.querySelectorAll('a') ?? [])].map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);

    expect(links).toEqual([
      ['Today', '/'],
      ['Week', '/week'],
      ['Courses', '/courses'],
      ['Availability', '/availability'],
      ['Grades', '/grades'],
      ['Focus', '/focus'],
      ['Settings', '/settings'],
    ]);
  });

  it('marks only the current page link with aria-current', async () => {
    const { el, go } = await renderAttached();

    await go('/courses/csci-3511'); // a page under Courses still counts as Courses

    const current = [...el.querySelectorAll('nav a[aria-current="page"]')].map((a) =>
      a.textContent?.trim(),
    );
    expect(current).toEqual(['Courses']);
  });

  it('leaves focus alone on the page load, then moves it to main after each navigation', async () => {
    const { el, go } = await renderAttached();
    const main = el.querySelector('main');

    expect(document.activeElement).not.toBe(main);

    await go('/settings');

    expect(document.activeElement).toBe(main);
  });
});
