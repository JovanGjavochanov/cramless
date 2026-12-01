// The courses feature's own routes, mounted under /courses by app.routes.ts.
import { Routes } from '@angular/router';

export const coursesRoutes: Routes = [
  {
    path: '',
    title: 'Courses · Cramless',
    loadComponent: () => import('./pages/course-list-page').then((m) => m.CourseListPage),
  },
  {
    // The router passes `:id` to the page's `id` input (withComponentInputBinding).
    path: ':id',
    title: 'Course · Cramless',
    loadComponent: () => import('./pages/course-detail-page').then((m) => m.CourseDetailPage),
  },
];
