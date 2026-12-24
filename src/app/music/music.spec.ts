import { parseSavedMusic, readMusicLink, STUDY_MUSIC } from './music';

const LIST = '37i9dQZF1DWWQRwui0ExPn';

describe('readMusicLink', () => {
  it.each([
    [`https://open.spotify.com/playlist/${LIST}?si=abc`, `/playlist/${LIST}`],
    [`https://open.spotify.com/intl-de/album/${LIST}`, `/album/${LIST}`],
    [`  https://open.spotify.com/track/${LIST}/  `, `/track/${LIST}`],
  ])('reads the Spotify link %s', (link, path) => {
    expect(readMusicLink(link)).toEqual({
      service: 'Spotify',
      url: `https://open.spotify.com${path}`,
      embedUrl: `https://open.spotify.com/embed${path}`,
    });
  });

  it.each([
    'https://www.youtube.com/watch?v=jfKfPfyJRdk&t=30s',
    'https://music.youtube.com/watch?v=jfKfPfyJRdk&si=abc',
    'https://youtu.be/jfKfPfyJRdk?si=abc',
    'https://www.youtube.com/live/jfKfPfyJRdk',
    // RD is a mix made for one person: only its video can be played here.
    'https://www.youtube.com/watch?v=jfKfPfyJRdk&list=RDjfKfPfyJRdk',
  ])('reads the YouTube video in %s', (link) => {
    expect(readMusicLink(link)).toEqual({
      service: 'YouTube',
      url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
      embedUrl: 'https://www.youtube-nocookie.com/embed/jfKfPfyJRdk',
    });
  });

  it('plays the whole playlist when a video was opened from one', () => {
    const list = 'PLabcdefghijklmnop';
    expect(
      readMusicLink(`https://www.youtube.com/watch?v=jfKfPfyJRdk&list=${list}`)?.embedUrl,
    ).toBe(`https://www.youtube-nocookie.com/embed/videoseries?list=${list}`);
  });

  it.each([
    ['nothing', ''],
    ['plain text', 'lofi beats'],
    ['another site', 'https://example.com/watch?v=jfKfPfyJRdk'],
    ['a site that only looks like Spotify', `https://open.spotify.com.example.com/track/${LIST}`],
    ['a script', 'javascript:alert(1)'],
    ['a link without https', `http://open.spotify.com/track/${LIST}`],
    ['a Spotify page that is no music', 'https://open.spotify.com/search'],
    ['a Spotify id with a path in it', 'https://open.spotify.com/track/../../evil'],
    ['the YouTube home page', 'https://www.youtube.com/'],
    ['a video id with extras', 'https://youtu.be/jfKfPfyJRdk/extra'],
  ])('refuses %s', (_what, text) => {
    expect(readMusicLink(text)).toBeNull();
  });

  it('accepts all the ready-made music, already in its short form', () => {
    for (const { url } of STUDY_MUSIC) {
      expect(readMusicLink(url)?.url).toBe(url);
    }
  });
});

describe('parseSavedMusic', () => {
  it('accepts what the app saves', () => {
    expect(parseSavedMusic([...STUDY_MUSIC])).toEqual({ ok: true, value: STUDY_MUSIC });
  });

  it.each([
    ['not a list', {}],
    ['an entry that is no object', [null]],
    ['a blank name', [{ ...STUDY_MUSIC[0], name: ' ' }]],
    ['a name that is too long', [{ ...STUDY_MUSIC[0], name: 'a'.repeat(61) }]],
    ['a link to another site', [{ name: 'A', url: 'https://example.com' }]],
  ])('refuses %s', (_what, data) => {
    expect(parseSavedMusic(data).ok).toBe(false);
  });
});
