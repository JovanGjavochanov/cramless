import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Shown for any address that doesn't match a route. */
@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <h1>Page not found</h1>
    <p>There's no page at this address.</p>
    <div><a class="button" routerLink="/">Back to Today</a></div>
  `,
})
export class NotFoundPage {}
