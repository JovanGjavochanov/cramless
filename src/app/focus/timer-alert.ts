// Tells the user a phase of the focus timer has ended, also when they're in
// another tab: a short sound, and the tab's title until they come back.
import { DOCUMENT } from '@angular/common';
import { inject, Service, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Phase } from './timer';

@Service()
export class TimerAlert {
  readonly #document = inject(DOCUMENT);
  readonly #title = inject(Title);
  readonly #soundOn = signal(true);
  #audio: AudioContext | null = null;

  /** Not saved, like the rest of the timer: a reload turns the sound on again. */
  readonly soundOn = this.#soundOn.asReadonly();

  setSound(on: boolean): void {
    this.#soundOn.set(on);
  }

  /** Call from a click: browsers only allow sound after the user has done something. */
  prepare(): void {
    // Missing in the tests' browser stand-in (jsdom).
    if (typeof AudioContext !== 'undefined') {
      this.#audio ??= new AudioContext();
      void this.#audio.resume();
    }
  }

  /** A phase ended by itself, and `next` is on now. */
  phaseEnded(next: Phase): void {
    if (this.#soundOn()) {
      this.#beep();
    }
    if (this.#document.hidden) {
      this.#showInTitle(next === 'focus' ? 'Break over' : 'Time for a break');
    }
  }

  /** Two short tones made by the browser, so there's no sound file to load. */
  #beep(): void {
    if (this.#audio === null) {
      return;
    }
    for (const [delay, pitch] of [
      [0, 660],
      [0.25, 880],
    ]) {
      const from = this.#audio.currentTime + delay;
      const tone = this.#audio.createOscillator();
      const volume = this.#audio.createGain();
      tone.frequency.value = pitch;
      // Fades out, because a tone that just stops makes a click.
      volume.gain.setValueAtTime(0.2, from);
      volume.gain.exponentialRampToValueAtTime(0.001, from + 0.2);
      tone.connect(volume).connect(this.#audio.destination);
      tone.start(from);
      tone.stop(from + 0.2);
    }
  }

  /** Puts `text` in the tab's title until the user is back on the tab. */
  #showInTitle(text: string): void {
    const before = this.#title.getTitle();
    const message = `${text} · Cramless`;
    this.#title.setTitle(message);
    this.#document.addEventListener(
      'visibilitychange',
      () => {
        // Unless something else changed the title in the meantime.
        if (this.#title.getTitle() === message) {
          this.#title.setTitle(before);
        }
      },
      { once: true },
    );
  }
}
