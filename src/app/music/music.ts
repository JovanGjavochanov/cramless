// What the music player can play, and the checks of saved music and search answers.
// Pure functions, so they can be tested without a browser.
import { ParseResult } from '../core/parse-result';

export type MusicKind = 'video' | 'playlist';

/** A video or a whole playlist on YouTube. */
export interface Music {
  kind: MusicKind;
  id: string;
  name: string;
}

/** A search result: also says whose it is, since many have the same name. */
export interface FoundMusic extends Music {
  channel: string;
}

/**
 * Ready-made choices, so there's something to press on the first visit. Normal videos
 * of some hours: a live radio would get a new address now and then.
 */
export const STUDY_MUSIC: readonly Music[] = [
  { kind: 'video', id: 'n61ULEU7CO0', name: 'Lofi' },
  { kind: 'video', id: '3G3vzexbf64', name: 'Piano' },
  { kind: 'video', id: 'oPVte6aMprI', name: 'Deep focus' },
  { kind: 'video', id: '0UN_HbOTTcI', name: 'Classical' },
  { kind: 'video', id: '9oc8Fa7tb8c', name: 'Rain sounds' },
];

const ID: Record<MusicKind, RegExp> = {
  video: /^[\w-]{11}$/,
  playlist: /^[\w-]{10,64}$/,
};

/** YouTube's own small player for this music. It starts by itself, right after the click. */
export function playerUrl({ kind, id }: Music): string {
  const player = 'https://www.youtube-nocookie.com/embed/';
  return kind === 'video'
    ? `${player}${id}?autoplay=1`
    : `${player}videoseries?list=${id}&autoplay=1`;
}

export function youTubeUrl({ kind, id }: Music): string {
  const page = kind === 'video' ? 'watch?v=' : 'playlist?list=';
  return `https://www.youtube.com/${page}${id}`;
}

/** Saved data can be anything, so every entry is checked. */
export function parseSavedMusic(data: unknown): ParseResult<Music[]> {
  return Array.isArray(data) && data.every(isMusic)
    ? { ok: true, value: data.map(({ kind, id, name }) => ({ kind, id, name })) }
    : { ok: false, errors: ['music: expected a list of YouTube videos and playlists'] };
}

/** Checks the answer of /api/music. Throwing puts the search in its error state. */
export function parseFoundMusic(data: unknown): FoundMusic[] {
  if (!Array.isArray(data) || !data.every(isFoundMusic)) {
    throw new Error('The music search gave an answer that is no list of music.');
  }
  return data;
}

function isFoundMusic(data: unknown): data is FoundMusic {
  return isMusic(data) && 'channel' in data && typeof data.channel === 'string';
}

/** The id becomes part of the player's address, so nothing else may be in it. */
function isMusic(data: unknown): data is Music {
  return (
    typeof data === 'object' &&
    data !== null &&
    'kind' in data &&
    (data.kind === 'video' || data.kind === 'playlist') &&
    'id' in data &&
    typeof data.id === 'string' &&
    ID[data.kind].test(data.id) &&
    'name' in data &&
    typeof data.name === 'string'
  );
}
