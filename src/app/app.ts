import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';

/** Root component: the page frame every route renders inside. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip-link" href="#main" (click)="skipToMain($event)">Skip to content</a>
    <header class="app-header">
      <a class="brand" routerLink="/">Cramless</a>
      <nav aria-label="Main">
        <ul class="nav-list">
          @for (link of links; track link.path) {
            <li>
              <!-- ariaCurrentWhenActive sets aria-current="page" on the active link. -->
              <a
                [routerLink]="link.path"
                routerLinkActive="active"
                ariaCurrentWhenActive="page"
                [routerLinkActiveOptions]="{ exact: link.path === '/' }"
                >{{ link.label }}</a
              >
            </li>
          }
        </ul>
      </nav>
    </header>
    <main #main id="main" class="app-main" tabindex="-1">
      <router-outlet />
    </main>
    <footer class="app-footer">
      <small>Cramless: study smart, never cram</small>
    </footer>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
    }
    .app-header,
    .app-footer {
      padding: 0.75rem 1rem;
    }
    .app-header {
      display: flex;
      flex-wrap: wrap; /* on a phone the nav drops below the name */
      align-items: center;
      gap: 0.5rem 1.5rem;
      border-bottom: 1px solid var(--border);
    }
    .brand {
      font-weight: 700;
      font-size: 1.25rem;
      color: inherit;
      text-decoration: none;
    }
    .nav-list {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .nav-list a {
      display: block;
      padding: 0.5rem 0.75rem; /* at least 24px tall, the WCAG target size */
      border-radius: 0.25rem;
      color: var(--text);
      text-decoration: none;
    }
    .nav-list a:hover {
      background: var(--bg);
    }
    /* Not colour alone: the active link is also bold and underlined. */
    .nav-list a.active {
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 0.3em;
    }
    .app-main {
      flex: 1;
      width: 100%;
      max-width: 72rem;
      margin-inline: auto;
      padding: 1rem;
    }
    .app-main:focus {
      outline: none;
    }
    .app-footer {
      border-top: 1px solid var(--border);
      color: var(--text-muted);
    }
    /* Hidden until focused with the keyboard (first Tab on the page). */
    .skip-link {
      position: absolute;
      left: 0.5rem;
      top: -3rem;
      padding: 0.5rem 0.75rem;
      background: var(--surface);
      color: var(--text);
      border: 2px solid var(--focus);
      border-radius: 0.25rem;
      z-index: 10;
    }
    .skip-link:focus {
      top: 0.5rem;
    }
  `,
})
export class App {
  readonly links = [
    { path: '/', label: 'Today' },
    { path: '/week', label: 'Week' },
    { path: '/courses', label: 'Courses' },
    { path: '/availability', label: 'Availability' },
    { path: '/grades', label: 'Grades' },
    { path: '/focus', label: 'Focus' },
    { path: '/settings', label: 'Settings' },
  ];

  // `private`, not `#main`: Angular can't set queries on #private fields.
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  /**
   * With <base href="/">, the browser would follow "#main" to "/#main" and load the
   * Today page from anywhere else. So the click is handled here: focus moves to the
   * content of the page you're on, and the URL doesn't change.
   */
  skipToMain(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  constructor() {
    // After a link is followed, move focus to the new page's content, so keyboard
    // and screen reader users start there instead of at the top of the header.
    // skip(1): the first navigation is the page load, where focus should stay put.
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        skip(1),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.main().nativeElement.focus());
  }
}
