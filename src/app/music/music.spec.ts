import { parseFoundMusic, parseSavedMusic, playerUrl, STUDY_MUSIC, youTubeUrl } from './music';

const video = { kind: 'video', id: 'n61ULEU7CO0', name: 'Lofi' } as const;
const playlist = { kind: 'playlist', id: 'PLabcdefghijklmnop', name: 'My mix' } as const;

describe('the addresses', () => {
  it('are built from the id', () => {
    expect(playerUrl(video)).toBe('https://www.youtube-nocookie.com/embed/n61ULEU7CO0?autoplay=1');
    expect(playerUrl(playlist)).toBe(
      'https://www.youtube-nocookie.com/embed/videoseries?list=PLabcdefghijklmnop&autoplay=1',
    );
    expect(youTubeUrl(video)).toBe('https://www.youtube.com/watch?v=n61ULEU7CO0');
    expect(youTubeUrl(playlist)).toBe('https://www.youtube.com/playlist?list=PLabcdefghijklmnop');
  });
});

const BAD: [string, unknown][] = [
  ['not a list', {}],
  ['an entry that is no object', [null]],
  ['an unknown kind', [{ ...video, kind: 'channel' }]],
  ['no name', [{ kind: 'video', id: video.id }]],
  ['a video id that is too long', [{ ...video, id: 'n61ULEU7CO0x' }]],
  // Would add its own settings to the player's address.
  ['a playlist id with more in it', [{ ...playlist, id: 'PLabcdefghijk&loop=1' }]],
  ['a path as an id', [{ ...playlist, id: '../../somewhere-else' }]],
];

describe('parseSavedMusic', () => {
  it('accepts what the app saves, and the ready-made music', () => {
    expect(parseSavedMusic([video, playlist])).toEqual({ ok: true, value: [video, playlist] });
    expect(parseSavedMusic([...STUDY_MUSIC]).ok).toBe(true);
  });

  it.each(BAD)('refuses %s', (_what, data) => {
    expect(parseSavedMusic(data).ok).toBe(false);
  });

  it('refuses the links saved by the first version of the player', () => {
    expect(parseSavedMusic([{ name: 'A', url: 'https://open.spotify.com/track/x' }]).ok).toBe(
      false,
    );
  });
});

describe('parseFoundMusic', () => {
  it('accepts results, and an empty list', () => {
    const found = [{ ...video, channel: 'Lofi Girl' }];
    expect(parseFoundMusic(found)).toEqual(found);
    expect(parseFoundMusic([])).toEqual([]);
  });

  it.each([...BAD, ['no channel', [video]] as [string, unknown]])('throws on %s', (_what, data) => {
    expect(() => parseFoundMusic(data)).toThrow();
  });
});
