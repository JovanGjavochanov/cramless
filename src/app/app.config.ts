import { provideHttpClient, withFetch } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // withComponentInputBinding: route parameters like `:id` arrive as component inputs.
    provideRouter(routes, withComponentInputBinding()),
    // HttpClient, which httpResource uses. withFetch: the browser's fetch() instead of XHR.
    provideHttpClient(withFetch()),
  ],
};
