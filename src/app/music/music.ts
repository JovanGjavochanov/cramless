// Which Spotify and YouTube links the music player can play, and the check of the
// saved ones. Pure functions, so they can be tested without a browser.
import { ParseResult } from '../core/parse-result';

export type MusicService = 'Spotify' | 'YouTube';

/** One entry in the player's lists. `url` is always a link that readMusicLink accepts. */
export interface Music {
  name: string;
  url: string;
}

/** What a pasted link turned out to be. */
export interface MusicLink {
  service: MusicService;
  /** The link without its extras (who shared it, language), so the same music is saved once. */
  url: string;
  /** The address of the service's own small player for this music. */
  embedUrl: string;
}

export const MAX_NAME_LENGTH = 60;

/** Ready-made choices, so there's something to press on the first visit. */
export const STUDY_MUSIC: readonly Music[] = [
  { name: 'Lofi beats', url: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn' },
  { name: 'Deep focus', url: 'https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ' },
  { name: 'Peaceful piano', url: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO' },
  // Not her live radio: a live stream gets a new address now and then.
  { name: 'Lofi Girl mix', url: 'https://www.youtube.com/watch?v=n61ULEU7CO0' },
];

// The optional "/intl-de" is the language Spotify adds to links in some countries.
const SPOTIFY_PATH =
  /^\/(?:intl-[a-z-]+\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]{22})\/?$/;
const YOUTUBE_HOSTS = ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com'];
const VIDEO_ID = /^[\w-]{11}$/;
// PL: a playlist, OLAK5uy_: an album on YouTube Music. The other kinds (mixes, liked
// videos) are made for one person, and can't be played on another site.
const PLAYLIST_ID = /^(PL|OLAK5uy_)[\w-]{10,60}$/;

/**
 * Reads a pasted link, or returns null when it isn't music the player can show. The
 * player's address is built here from a checked id, never taken from what was pasted,
 * so a link can't put any other website inside Cramless.
 */
export function readMusicLink(text: string): MusicLink | null {
  const address = text.trim();
  if (!URL.canParse(address)) {
    return null;
  }
  const link = new URL(address);
  if (link.protocol !== 'https:') {
    return null;
  }
  if (link.host === 'open.spotify.com') {
    const [, kind, id] = SPOTIFY_PATH.exec(link.pathname) ?? [];
    return id === undefined
      ? null
      : {
          service: 'Spotify',
          url: `https://open.spotify.com/${kind}/${id}`,
          embedUrl: `https://open.spotify.com/embed/${kind}/${id}`,
        };
  }
  return readYouTubeLink(link);
}

function readYouTubeLink(link: URL): MusicLink | null {
  const short = link.host === 'youtu.be';
  if (!short && !YOUTUBE_HOSTS.includes(link.host)) {
    return null;
  }
  // A video opened from a playlist has both ids: then the whole playlist is meant.
  const list = link.searchParams.get('list') ?? '';
  if (PLAYLIST_ID.test(list)) {
    return {
      service: 'YouTube',
      url: `https://www.youtube.com/playlist?list=${list}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`,
    };
  }
  // youtu.be/<id>, youtube.com/live/<id> or youtube.com/watch?v=<id>
  const video = short
    ? link.pathname.slice(1)
    : link.pathname.startsWith('/live/')
      ? link.pathname.slice('/live/'.length)
      : (link.searchParams.get('v') ?? '');
  return VIDEO_ID.test(video)
    ? {
        service: 'YouTube',
        url: `https://www.youtube.com/watch?v=${video}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${video}`,
      }
    : null;
}

/** Saved data can be anything, so every entry is checked like a pasted one. */
export function parseSavedMusic(data: unknown): ParseResult<Music[]> {
  return Array.isArray(data) && data.every(isMusic)
    ? { ok: true, value: data.map(({ name, url }) => ({ name, url })) }
    : { ok: false, errors: ['music: expected a list of names and Spotify or YouTube links'] };
}

function isMusic(data: unknown): data is Music {
  return (
    typeof data === 'object' &&
    data !== null &&
    'name' in data &&
    typeof data.name === 'string' &&
    data.name.trim() !== '' &&
    data.name.length <= MAX_NAME_LENGTH &&
    'url' in data &&
    typeof data.url === 'string' &&
    readMusicLink(data.url) !== null
  );
}
