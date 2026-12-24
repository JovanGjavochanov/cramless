import { parseArticles } from './wikipedia';

function page(index: number, title: string, more: object = {}) {
  return {
    pageid: 100 - index,
    index,
    title,
    fullurl: `https://en.wikipedia.org/wiki/${title}`,
    description: `About ${title}`,
    extract: `${title} is something.`,
    ...more,
  };
}

describe('parseArticles', () => {
  it('puts the best match first, whatever order the pages come in', () => {
    const articles = parseArticles({
      query: { pages: [page(2, 'JavaScript'), page(1, 'Angular')] },
    });

    expect(articles.map((a) => a.title)).toEqual(['Angular', 'JavaScript']);
    expect(articles[0]).toEqual({
      id: 99,
      title: 'Angular',
      description: 'About Angular',
      extract: 'Angular is something.',
      url: 'https://en.wikipedia.org/wiki/Angular',
    });
  });

  it('reads an answer without results as an empty list', () => {
    expect(parseArticles({ batchcomplete: true })).toEqual([]);
  });

  it('leaves out pages that only list the meanings of a word', () => {
    const meanings = page(1, 'Docker', { pageprops: { disambiguation: '' } });
    const articles = parseArticles({ query: { pages: [meanings, page(2, 'Docker (software)')] } });

    expect(articles.map((a) => a.title)).toEqual(['Docker (software)']);
  });

  it('removes the empty brackets where a pronunciation was left out', () => {
    const extract = 'Kubernetes (), also known as K8s (short), runs containers.';
    const [article] = parseArticles({ query: { pages: [page(1, 'Kubernetes', { extract })] } });

    expect(article.extract).toBe('Kubernetes, also known as K8s (short), runs containers.');
  });

  it('accepts a page without a description or text', () => {
    const [article] = parseArticles({
      query: { pages: [page(1, 'Angular', { description: undefined, extract: undefined })] },
    });

    expect(article.description).toBe('');
    expect(article.extract).toBe('');
  });

  it("refuses Wikipedia's own errors, which come with status 200", () => {
    expect(() => parseArticles({ error: { code: 'ratelimited' } })).toThrow();
  });

  it('refuses anything with another shape', () => {
    for (const data of [null, 'text', [], { query: null }, { query: { pages: {} } }]) {
      expect(() => parseArticles(data)).toThrow();
    }
    expect(() => parseArticles({ query: { pages: [page(1, 'A', { title: 5 })] } })).toThrow();
  });

  it('refuses a link that leaves Wikipedia', () => {
    for (const fullurl of ['javascript:alert(1)', 'https://example.com/wiki/A']) {
      expect(() => parseArticles({ query: { pages: [page(1, 'A', { fullurl })] } })).toThrow();
    }
  });
});
