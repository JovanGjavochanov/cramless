import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';
import { ThemeStore } from './core/theme-store';
import { MusicDock } from './music/music-dock';
import { MusicStore } from './music/music-store';
import { Icon, IconName } from './shared/icon';

interface NavLink {
  path: string;
  label: string;
  icon: IconName;
}

/** Root component: the sidebar (a top bar on a phone) and the page every route renders inside. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, MusicDock],
  template: `
    <a class="skip-link" href="#main" (click)="skipToMain($event)">Skip to content</a>
    <header class="sidebar" [class.open]="menuOpen()" (keydown.escape)="closeMenu()">
      <div class="top">
        <a class="brand" routerLink="/">
          <span class="mark" aria-hidden="true">C</span>
          <span>Cramless</span>
        </a>
        <!-- Only shown on narrow screens; on wide ones the links are always there. -->
        <button
          #menuButton
          type="button"
          class="secondary menu-button"
          aria-controls="menu"
          [attr.aria-expanded]="menuOpen()"
          (click)="menuOpen.set(!menuOpen())"
        >
          <app-icon [name]="menuOpen() ? 'close' : 'menu'" />
          Menu
        </button>
      </div>

      <div id="menu" class="menu">
        <nav aria-label="Main">
          @for (group of groups; track group.title) {
            <p class="group" [id]="group.id">{{ group.title }}</p>
            <ul [attr.aria-labelledby]="group.id">
              @for (link of group.links; track link.path) {
                <li>
                  <!-- ariaCurrentWhenActive sets aria-current="page" on the active link. -->
                  <a
                    [routerLink]="link.path"
                    routerLinkActive="active"
                    ariaCurrentWhenActive="page"
                    [routerLinkActiveOptions]="{ exact: link.path === '/' }"
                    ><app-icon [name]="link.icon" />{{ link.label }}</a
                  >
                </li>
              }
            </ul>
          }
        </nav>

        <!-- role="switch": read out as "Dark mode, on" or "off". -->
        <button
          type="button"
          class="theme"
          role="switch"
          [attr.aria-checked]="theme.isDark()"
          (click)="theme.choose(theme.isDark() ? 'light' : 'dark')"
        >
          <app-icon [name]="theme.isDark() ? 'moon' : 'sun'" />
          Dark mode
          <span class="track"></span>
        </button>
      </div>
    </header>

    <div class="page" [class.with-player]="music.current() !== null">
      <main #main id="main" class="app-main" tabindex="-1">
        <router-outlet />
      </main>
      <footer class="app-footer">
        Cramless: study smart, never cram. A student project, not an official UACS website.
      </footer>
    </div>
    <app-music-dock />
  `,
  styleUrl: './app.css',
})
export class App {
  protected readonly theme = inject(ThemeStore);
  protected readonly music = inject(MusicStore);

  readonly groups: { id: string; title: string; links: NavLink[] }[] = [
    {
      id: 'nav-plan',
      title: 'Study plan',
      links: [
        { path: '/', label: 'Today', icon: 'home' },
        { path: '/week', label: 'Week', icon: 'week' },
        { path: '/focus', label: 'Focus', icon: 'focus' },
      ],
    },
    {
      id: 'nav-semester',
      title: 'Semester',
      links: [
        { path: '/courses', label: 'Courses', icon: 'courses' },
        { path: '/timetable', label: 'Timetable', icon: 'timetable' },
        { path: '/grades', label: 'Grades', icon: 'grades' },
      ],
    },
    {
      id: 'nav-setup',
      title: 'Setup',
      links: [
        { path: '/availability', label: 'Availability', icon: 'free' },
        { path: '/settings', label: 'Settings', icon: 'settings' },
      ],
    },
  ];

  /** Whether the links are shown on a narrow screen. */
  protected readonly menuOpen = signal(false);

  // `private`, not `#main`: Angular can't set queries on #private fields.
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly menuButton = viewChild.required<ElementRef<HTMLElement>>('menuButton');

  /**
   * With <base href="/">, the browser would follow "#main" to "/#main" and load the
   * Today page from anywhere else. So the click is handled here: focus moves to the
   * content of the page you're on, and the URL doesn't change.
   */
  skipToMain(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  /** Escape closes the menu; the focus goes back to its button, since the links are hidden. */
  protected closeMenu(): void {
    if (this.menuOpen()) {
      this.menuOpen.set(false);
      this.menuButton().nativeElement.focus();
    }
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
      .subscribe(() => {
        this.menuOpen.set(false);
        this.main().nativeElement.focus();
      });
  }
}
