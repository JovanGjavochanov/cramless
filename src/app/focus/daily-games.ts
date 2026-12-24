import { Component } from '@angular/core';
import { GameName, GamePicture } from './game-picture';

interface DailyGame {
  name: string;
  /** Who runs the site the link goes to. */
  site: string;
  kind: string;
  goal: string;
  url: string;
  picture: GameName;
}

/**
 * Short daily puzzles on other websites. They're links, because these sites
 * don't let their games run inside another page, or offer no way to do it.
 */
const GAMES: readonly DailyGame[] = [
  {
    name: 'Wordle',
    site: 'The New York Times',
    kind: 'Words',
    goal: 'Guess the five-letter word in six tries.',
    url: 'https://www.nytimes.com/games/wordle/index.html',
    picture: 'wordle',
  },
  {
    name: 'Connections',
    site: 'The New York Times',
    kind: 'Words',
    goal: 'Sort 16 words into four groups that belong together.',
    url: 'https://www.nytimes.com/games/connections',
    picture: 'connections',
  },
  {
    name: 'Krillion',
    site: 'krillion.io',
    kind: 'Words',
    goal: 'Answer seven prompts, 25 seconds each. The rarer your answer, the deeper you dive.',
    url: 'https://krillion.io',
    picture: 'krillion',
  },
  {
    name: 'Nerdle',
    site: 'nerdlegame.com',
    kind: 'Numbers',
    goal: 'Like Wordle, but you guess a calculation.',
    url: 'https://nerdlegame.com',
    picture: 'nerdle',
  },
  {
    name: 'Worldle',
    site: 'teuteuf.fr',
    kind: 'Geography',
    goal: 'Name the country from its outline.',
    url: 'https://worldle.teuteuf.fr',
    picture: 'worldle',
  },
  {
    name: 'Bandle',
    site: 'bandle.app',
    kind: 'Music',
    goal: 'Name the song as its instruments join in one by one. Turn your sound on.',
    url: 'https://bandle.app',
    picture: 'bandle',
  },
  {
    name: 'Chess puzzle',
    site: 'Lichess',
    kind: 'Chess',
    goal: "Find the best moves in today's position.",
    url: 'https://lichess.org/training/daily',
    picture: 'chess',
  },
];

@Component({
  selector: 'app-daily-games',
  imports: [GamePicture],
  template: `
    <ul>
      @for (game of games; track game.url) {
        <li class="link-card">
          <app-game-picture [name]="game.picture" />
          <div>
            <h3>
              <a class="name-link" [href]="game.url" target="_blank" rel="noopener">
                {{ game.name }}<span class="visually-hidden"> (opens in a new tab)</span>
              </a>
              <span class="badge">{{ game.kind }}</span>
            </h3>
            <p>{{ game.goal }}</p>
            <p class="site">{{ game.site }}</p>
          </div>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(17rem, 100%), 1fr));
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      gap: 0.75rem;
      padding: 0.75rem;
      background: var(--inset);
      border: 1px solid var(--border);
      border-radius: var(--radius-small);
    }
    app-game-picture {
      flex: none;
    }
    h3 {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 0.5rem;
      margin: 0;
      font-size: 1rem;
    }
    p {
      margin: 0.25rem 0 0;
    }
    .site {
      color: var(--text-muted);
      font-size: 0.875rem;
    }
  `,
})
export class DailyGames {
  protected readonly games = GAMES;
}
