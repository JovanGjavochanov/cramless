import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { debounce, form, FormField } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { CourseStore } from '../courses/course-store';
import { MIN_SEARCH_LENGTH, parseArticles, searchParams, WIKIPEDIA_API } from './wikipedia';

/** How long to wait after the last key before searching, in milliseconds. */
export const TYPING_PAUSE = 400;

/** Finds Wikipedia articles about a topic, starting from its title and searching as you type. */
@Component({
  selector: 'app-articles-page',
  imports: [FormField, RouterLink],
  template: `
    @if (topic(); as topic) {
      <a class="back button secondary small" [routerLink]="['/courses', id()]"
        >← {{ course()?.name }}</a
      >
      <div>
        <h1>Read about {{ topic.title }}</h1>
        <p class="lead">
          Articles from the English Wikipedia. If they don't fit, search for one idea from the
          topic. What you type here is sent to Wikipedia.
        </p>
      </div>

      <div class="form" role="search">
        <div class="field">
          <label for="article-search">Search Wikipedia</label>
          <input
            #box
            id="article-search"
            type="search"
            autocomplete="off"
            [formField]="searchForm.text"
          />
        </div>
      </div>

      <!-- Always in the page, so screen readers announce it when the text changes. -->
      <p role="status" class="muted">{{ status() }}</p>

      @if (articles.error()) {
        <div class="alert" role="alert">
          <p><strong>The search didn't work.</strong> Check your connection and try again.</p>
          <div class="actions">
            <button type="button" class="small" (click)="retry(box)">Try again</button>
          </div>
        </div>
      } @else if (articles.hasValue() && articles.value().length > 0) {
        <ul class="card-grid">
          @for (article of articles.value(); track article.id) {
            <li>
              <article class="card link-card">
                <div>
                  <h2>
                    <a class="name-link" [href]="article.url" target="_blank" rel="noopener"
                      >{{ article.title
                      }}<span class="visually-hidden"> (opens in a new tab)</span></a
                    >
                  </h2>
                  <p class="muted">{{ article.description }}</p>
                </div>
                <p>{{ article.extract }}</p>
              </article>
            </li>
          }
        </ul>
        <p class="hint">The texts are from Wikipedia, under the CC BY-SA 4.0 licence.</p>
      }
    } @else {
      <h1>Not found</h1>
      <p>There's no {{ course() ? 'topic' : 'course' }} with this address.</p>
      <a class="button" routerLink="/courses">Back to your courses</a>
    }
  `,
  styles: `
    .back {
      justify-self: start;
    }
    .card {
      height: 100%;
    }
  `,
})
export class ArticlesPage {
  readonly #courses = inject(CourseStore);

  /** `:id` and `:topicId` from the URL, passed in by the router. */
  readonly id = input.required<string>();
  readonly topicId = input.required<string>();

  protected readonly course = computed(() => this.#courses.byId(this.id()));
  protected readonly topic = computed(() =>
    this.course()?.topics.find((t) => t.id === this.topicId()),
  );

  /** Starts as the topic's title; the student can change it. */
  readonly #search = linkedSignal(() => ({ text: this.topic()?.title ?? '' }));
  /** debounce: #search only changes once the typing pauses, so not every key is a request. */
  protected readonly searchForm = form(this.#search, (path) => debounce(path.text, TYPING_PAUSE));

  readonly #text = computed(() => this.#search().text.trim());

  /**
   * Asks again whenever the text changes. An unanswered request is cancelled then, so a
   * slow old answer can't replace a newer one. No request while the text is too short.
   */
  protected readonly articles = httpResource(
    () =>
      this.#text().length < MIN_SEARCH_LENGTH
        ? undefined
        : { url: WIKIPEDIA_API, params: searchParams(this.#text()) },
    { parse: parseArticles },
  );

  /** The button disappears while searching, so the keyboard focus goes back to the box. */
  protected retry(box: HTMLInputElement): void {
    box.focus();
    this.articles.reload();
  }

  protected readonly status = computed(() => {
    if (this.#text().length < MIN_SEARCH_LENGTH) {
      return `Type at least ${MIN_SEARCH_LENGTH} letters to search.`;
    }
    if (this.articles.isLoading()) {
      return 'Searching…';
    }
    if (!this.articles.hasValue()) {
      return ''; // the error has its own message
    }
    const count = this.articles.value().length;
    return count === 0
      ? `Nothing found for "${this.#text()}". Try fewer or other words.`
      : `${count} ${count === 1 ? 'article' : 'articles'} for "${this.#text()}".`;
  });
}
