// Every page is lazy-loaded: its code is a separate file the browser downloads
// on the first visit, so the start page doesn't wait for the whole app.
// `title` sets the browser tab title, which screen readers announce on navigation.
import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full', // only the empty path itself, not every path (they all start with '')
    title: 'Today · Cramless',
    loadComponent: () => import('./today/today-page').then((m) => m.TodayPage),
  },
  {
    // ?week=2026-12-14 picks the week; it arrives as the page's `week` input.
    path: 'week',
    title: 'Week · Cramless',
    loadComponent: () => import('./plan/pages/week-page').then((m) => m.WeekPage),
  },
  {
    path: 'courses',
    loadChildren: () => import('./courses/courses.routes').then((m) => m.coursesRoutes),
  },
  {
    path: 'availability',
    title: 'Availability · Cramless',
    loadComponent: () =>
      import('./availability/availability-page').then((m) => m.AvailabilityPage),
  },
  {
    path: 'settings',
    title: 'Settings · Cramless',
    loadComponent: () => import('./settings/settings-page').then((m) => m.SettingsPage),
  },
  {
    // Last, because routes are matched in order and '**' matches anything.
    path: '**',
    title: 'Page not found · Cramless',
    loadComponent: () => import('./shared/not-found-page').then((m) => m.NotFoundPage),
  },
];
