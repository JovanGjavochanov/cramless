// The form for adding your own music: its values and rules (see course-form.ts for the pattern).
import { maxLength, schema, validate } from '@angular/forms/signals';
import { requiredText } from '../shared/forms/required-text';
import { MAX_NAME_LENGTH, readMusicLink } from './music';

export interface MusicFormValue {
  link: string;
  name: string;
}

export const EMPTY_MUSIC_FORM: MusicFormValue = { link: '', name: '' };

export const musicSchema = schema<MusicFormValue>((music) => {
  requiredText(music.link, 'Paste a link.');
  validate(music.link, ({ value }) =>
    value().trim() === '' || readMusicLink(value()) !== null
      ? undefined
      : {
          kind: 'link',
          message: "That isn't a link to a song, album or playlist on Spotify or YouTube.",
        },
  );
  requiredText(music.name, 'Give it a name.');
  maxLength(music.name, MAX_NAME_LENGTH, {
    message: `Use at most ${MAX_NAME_LENGTH} characters.`,
  });
});
