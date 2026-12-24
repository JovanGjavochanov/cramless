// The one piece of Cramless that runs on a server (a Vercel Function, at /api/music).
// It searches YouTube, because that needs a secret key and everything in src/ can be
// read by anyone. The key is an environment variable on Vercel, never in the code.
// The package.json next to it tells Node to read this file as a modern module (import/export).

/** Node's `process`: only the part used here, so the project needs no types package. */
declare const process: { env: { YOUTUBE_API_KEY?: string } };

const YOUTUBE_SEARCH = 'https://www.googleapis.com/youtube/v3/search';
const MAX_SEARCH_LENGTH = 100;
const A_DAY = 24 * 60 * 60;

/** GET /api/music?q=<words>&kind=video|playlist answers with [{ kind, id, name, channel }]. */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const text = params.get('q')?.trim() ?? '';
  const kind = params.get('kind');
  if (text === '' || text.length > MAX_SEARCH_LENGTH || (kind !== 'video' && kind !== 'playlist')) {
    return failed(400);
  }
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    return failed(503);
  }

  const search = new URLSearchParams({
    part: 'snippet',
    q: text,
    type: kind,
    maxResults: '8',
    regionCode: 'MK', // only what can be watched in North Macedonia
    // Some videos only play on youtube.com. YouTube takes this filter only for videos.
    ...(kind === 'video' ? { videoEmbeddable: 'true', videoSyndicated: 'true' } : {}),
  });
  try {
    const answer = await fetch(`${YOUTUBE_SEARCH}?${search}`, {
      headers: { 'X-Goog-Api-Key': key }, // not in the address, which ends up in logs
    });
    if (!answer.ok) {
      // YouTube says no with 403 or 429 when the day's 100 searches are used up.
      const limit = answer.status === 429 || (await answer.text()).includes('quotaExceeded');
      return failed(limit ? 429 : 502);
    }
    const { items } = (await answer.json()) as { items?: SearchItem[] };
    return Response.json((items ?? []).map(readItem), {
      // Vercel remembers the answer for a day, so the same search again costs nothing.
      headers: { 'Cache-Control': `public, max-age=0, s-maxage=${A_DAY}` },
    });
  } catch {
    return failed(502); // no connection, or an answer that isn't what YouTube promises
  }
}

/** The part of YouTube's answer that's used. The app checks the values once more. */
interface SearchItem {
  id: { videoId?: string; playlistId?: string };
  snippet: { title: string; channelTitle: string };
}

function readItem({ id, snippet }: SearchItem) {
  return {
    kind: id.videoId === undefined ? 'playlist' : 'video',
    id: id.videoId ?? id.playlistId,
    name: plainText(snippet.title),
    channel: plainText(snippet.channelTitle),
  };
}

/** YouTube sends titles as HTML: "Rock &amp; Roll". &amp; goes last, or "&amp;lt;" would become "<". */
function plainText(html: string): string {
  return html
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

function failed(status: number): Response {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
}
