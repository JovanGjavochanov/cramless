// The server function that searches YouTube (api/music.ts), with a stand-in for YouTube.
import { GET } from '../../../api/music';

describe('GET /api/music', () => {
  const youTube = vi.fn<typeof fetch>();

  beforeEach(() => {
    youTube.mockReset();
    vi.stubGlobal('fetch', youTube);
    vi.stubEnv('YOUTUBE_API_KEY', 'test-key');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const get = (query: string) => GET(new Request(`https://cramless.test/api/music?${query}`));

  it('gives the results, with readable titles', async () => {
    youTube.mockResolvedValue(
      Response.json({
        items: [
          {
            id: { videoId: 'n61ULEU7CO0' },
            snippet: { title: 'Rock &amp; Roll &#39;n&#39; more', channelTitle: 'A &quot;B&quot;' },
          },
          { id: { playlistId: 'PLabcdefghij' }, snippet: { title: '&amp;lt;', channelTitle: 'C' } },
        ],
      }),
    );

    const answer = await get('q=rock&kind=video');

    expect(await answer.json()).toEqual([
      { kind: 'video', id: 'n61ULEU7CO0', name: "Rock & Roll 'n' more", channel: 'A "B"' },
      { kind: 'playlist', id: 'PLabcdefghij', name: '&lt;', channel: 'C' },
    ]);
    expect(answer.headers.get('Cache-Control')).toContain('s-maxage=86400');
  });

  it('sends the key as a header, and asks only for videos that play on other sites', async () => {
    youTube.mockImplementation(async () => Response.json({ items: [] }));

    await get('q=%20lofi%20&kind=video');
    await get('q=lofi&kind=playlist');

    const [[video, options], [playlist]] = youTube.mock.calls;
    expect(options?.headers).toEqual({ 'X-Goog-Api-Key': 'test-key' });
    expect(String(video)).not.toContain('test-key');
    expect(new URL(String(video)).searchParams.get('q')).toBe('lofi');
    expect(String(video)).toContain('videoEmbeddable=true');
    // YouTube refuses a playlist search with this filter.
    expect(String(playlist)).not.toContain('videoEmbeddable');
  });

  it.each([
    '',
    'q=lofi',
    'q=%20&kind=video',
    'q=lofi&kind=channel',
    `q=${'a'.repeat(101)}&kind=video`,
  ])('refuses "%s" without asking YouTube', async (query) => {
    expect((await get(query)).status).toBe(400);
    expect(youTube).not.toHaveBeenCalled();
  });

  it('says 503 when no key is set', async () => {
    vi.stubEnv('YOUTUBE_API_KEY', '');
    expect((await get('q=lofi&kind=video')).status).toBe(503);
    expect(youTube).not.toHaveBeenCalled();
  });

  it.each([
    [403, '{"error":{"errors":[{"reason":"quotaExceeded"}]}}', 429],
    [429, '', 429],
    [403, '{"error":{"message":"Permission denied"}}', 502],
    [200, 'not json', 502],
  ])("turns YouTube's %i %s into %i, and doesn't remember it", async (status, body, expected) => {
    youTube.mockResolvedValue(new Response(body, { status }));
    const answer = await get('q=lofi&kind=video');
    expect(answer.status).toBe(expected);
    expect(answer.headers.get('Cache-Control')).toBe('no-store');
  });

  it('says 502 when YouTube cannot be reached', async () => {
    youTube.mockRejectedValue(new TypeError('offline'));
    expect((await get('q=lofi&kind=video')).status).toBe(502);
  });
});
