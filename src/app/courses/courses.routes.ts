// The courses feature's own routes, mounted under /courses by app.routes.ts.
// The router passes `:id`, `:topicId` and `:projectId` to the pages' inputs
// of the same name (withComponentInputBinding).
import { Routes } from '@angular/router';

export const coursesRoutes: Routes = [
  {
    path: '',
    title: 'Courses · Cramless',
    loadComponent: () => import('./pages/course-list-page').then((m) => m.CourseListPage),
  },
  {
    // Before ':id', because routes match in order and ':id' would match "new" too.
    path: 'new',
    title: 'Add a course · Cramless',
    loadComponent: () => import('./pages/course-form-page').then((m) => m.CourseFormPage),
  },
  {
    path: ':id',
    title: 'Course · Cramless',
    loadComponent: () => import('./pages/course-detail-page').then((m) => m.CourseDetailPage),
  },
  {
    path: ':id/edit',
    title: 'Edit course · Cramless',
    loadComponent: () => import('./pages/course-form-page').then((m) => m.CourseFormPage),
  },
  {
    path: ':id/topics/new',
    title: 'Add a topic · Cramless',
    loadComponent: () => import('./pages/topic-form-page').then((m) => m.TopicFormPage),
  },
  {
    path: ':id/topics/:topicId/edit',
    title: 'Edit topic · Cramless',
    loadComponent: () => import('./pages/topic-form-page').then((m) => m.TopicFormPage),
  },
  {
    path: ':id/projects/new',
    title: 'Add a project · Cramless',
    loadComponent: () =>
      import('../projects/pages/project-form-page').then((m) => m.ProjectFormPage),
  },
  {
    path: ':id/projects/:projectId/edit',
    title: 'Edit project · Cramless',
    loadComponent: () =>
      import('../projects/pages/project-form-page').then((m) => m.ProjectFormPage),
  },
];
