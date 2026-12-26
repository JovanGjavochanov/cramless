// What Cramless asks Wikipedia, and the check of what comes back. Pure, so it can be
// tested without a network. The search is public: it needs no account and no key.

export const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';
const ARTICLE_START = 'https://en.wikipedia.org/wiki/';

/** Shorter searches find anything and nothing. */
export const MIN_SEARCH_LENGTH = 2;

export interface Article {
  id: number;
  title: string;
  /** Wikipedia's few words on what it is, e.g. "Programming language"; '' when it has none. */
  description: string;
  /** The first sentences of the article. */
  extract: string;
  url: string;
}

/** The parameters of a search: the best 6 articles, each with its first two sentences. */
export function searchParams(text: string): Record<string, string | number> {
  return {
    action: 'query',
    generator: 'search',
    gsrsearch: text,
    gsrlimit: 6,
    prop: 'extracts|info|description|pageprops',
    ppprop: 'disambiguation',
    exintro: 1,
    explaintext: 1,
    exsentences: 2,
    inprop: 'url',
    format: 'json',
    formatversion: 2,
    origin: '*', // lets a page on another address read the answer (CORS)
  };
}

/**
 * Checks the answer and returns the articles, the best match first. Throwing puts the
 * page's resource in its error state. Wikipedia reports its own errors with status 200
 * and an "error" field, so those have to be caught here too.
 */
export function parseArticles(data: unknown): Article[] {
  if (!isObject(data) || 'error' in data) {
    throw new Error('Wikipedia answered with an error.');
  }
  if (data['query'] === undefined) {
    return []; // how Wikipedia says that nothing was found
  }
  const pages = isObject(data['query']) ? data['query']['pages'] : undefined;
  if (!Array.isArray(pages)) {
    throw new Error("Wikipedia's answer has no list of pages.");
  }
  // Left out: pages that only list what a word can mean ("Docker most often refers to:").
  // The rest come sorted by id; `index` is their place in the search results.
  return pages
    .filter((page: unknown) => !isListOfMeanings(page))
    .map(readPage)
    .sort((a, b) => a.index - b.index)
    .map(({ article }) => article);
}

function readPage(page: unknown): { index: number; article: Article } {
  if (isObject(page)) {
    const { pageid, index, title, fullurl, description, extract } = page;
    if (
      typeof pageid === 'number' &&
      typeof index === 'number' &&
      typeof title === 'string' &&
      typeof fullurl === 'string' &&
      fullurl.startsWith(ARTICLE_START) // so a link can't lead anywhere else
    ) {
      return {
        index,
        article: {
          id: pageid,
          title,
          url: fullurl,
          description: typeof description === 'string' ? description : '',
          extract: typeof extract === 'string' ? withoutEmptyBrackets(extract) : '',
        },
      };
    }
  }
  throw new Error("A page in Wikipedia's answer is incomplete.");
}

/** Wikipedia leaves out how a word is pronounced, but not its brackets: "Kubernetes (), also …". */
function withoutEmptyBrackets(text: string): string {
  return text.replace(/ \([\s,;]*\)/g, '');
}

/** Wikipedia marks these with a "disambiguation" property, whose value is empty. */
function isListOfMeanings(page: unknown): boolean {
  return isObject(page) && isObject(page['pageprops']) && 'disambiguation' in page['pageprops'];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
