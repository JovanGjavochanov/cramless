// The courses feature's own routes, mounted under /courses by app.routes.ts.
// The router passes `:id`, `:topicId` and `:projectId` to the pages' inputs
// of the same name (withComponentInputBinding).
import { inject } from '@angular/core';
import { ResolveFn, Routes } from '@angular/router';
import { CourseStore } from './course-store';

/**
 * The course page's tab title names the course. Screen readers read the title
 * when a page opens, so "Course" alone would make every course sound the same.
 */
const courseTitle: ResolveFn<string> = (route) => {
  const course = inject(CourseStore).byId(route.paramMap.get('id') ?? '');
  return course === undefined
    ? 'Course not found · Cramless'
    : `${course.code} ${course.name} · Cramless`;
};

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
    title: courseTitle,
    loadComponent: () => import('./pages/course-detail-page').then((m) => m.CourseDetailPage),
  },
  {
    path: ':id/edit',
    title: 'Edit course · Cramless',
    loadComponent: () => import('./pages/course-form-page').then((m) => m.CourseFormPage),
  },
  {
    path: ':id/grading',
    title: 'Grading parts · Cramless',
    loadComponent: () => import('./pages/grading-form-page').then((m) => m.GradingFormPage),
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
    path: ':id/topics/:topicId/articles',
    title: 'Read about a topic · Cramless',
    loadComponent: () => import('../articles/articles-page').then((m) => m.ArticlesPage),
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
