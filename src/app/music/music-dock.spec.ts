import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MusicDock } from './music-dock';

describe('MusicDock', () => {
  let fixture: ComponentFixture<MusicDock>;
  let el: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
  });

  /** Opens the dock, attached to the page (focus only works there). */
  async function open(): Promise<void> {
    fixture = TestBed.createComponent(MusicDock);
    el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
    onTestFinished(() => el.remove());
    fixture.detectChanges();
    toggle().click();
    // The panel is loaded when it's first opened.
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('app-music-panel')).not.toBeNull();
    });
  }

  const toggle = () => el.querySelector<HTMLButtonElement>('.toggle')!;
  const panel = () => el.querySelector<HTMLElement>('#music-panel')!;
  const player = () => el.querySelector('iframe');
  const status = () => el.querySelector('[role="status"]')?.textContent;

  async function press(name: string): Promise<void> {
    const button = [...el.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name,
    );
    if (!button) {
      throw new Error(`No button "${name}"`);
    }
    button.click();
    await fixture.whenStable();
  }

  async function save(link: string, name: string): Promise<void> {
    for (const [id, value] of [
      ['music-link', link],
      ['music-name', name],
    ]) {
      const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    await press('Save music');
  }

  it('loads nothing from Spotify or YouTube until something is chosen', async () => {
    await open();
    expect(player()).toBeNull();

    await press('Lofi beats');

    expect(player()?.src).toBe('https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn');
    expect(player()?.title).toBe('Spotify player: Lofi beats');
  });

  it('keeps the same Spotify player while hidden, so the music goes on', async () => {
    await open();
    await press('Lofi beats');
    const before = player();

    await press('Hide music');
    expect(panel().hidden).toBe(true);
    expect(player()).toBe(before);

    await press('Music');
    expect(panel().hidden).toBe(false);
    expect(player()).toBe(before);
  });

  it('stops YouTube when hidden, because its rules ask for a visible player', async () => {
    await open();
    await press('Lofi Girl mix');
    expect(player()?.src).toBe('https://www.youtube-nocookie.com/embed/n61ULEU7CO0');

    await press('Hide music');

    expect(player()).toBeNull();
  });

  it('makes a new frame for other music, so Back still goes to the last page', async () => {
    await open();
    await press('Lofi beats');
    const before = player();

    await press('Deep focus');

    expect(player()).not.toBe(before);
    expect(el.querySelectorAll('iframe')).toHaveLength(1);
  });

  it('hides with Escape and gives the focus back to the button', async () => {
    await open();
    el.querySelector<HTMLElement>('.choices button')!.focus();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();

    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle());
  });

  it('saves your own music for the next visit, and removes it', async () => {
    await open();
    await save('https://youtu.be/4xDzrJKXOOY?si=shared', ' Synthwave ');
    expect(status()).toBe('Saved Synthwave.');

    // A reload: new stores, the same storage.
    el.remove();
    TestBed.resetTestingModule();
    await open();
    await press('Choose: Synthwave');
    expect(player()?.src).toBe('https://www.youtube-nocookie.com/embed/4xDzrJKXOOY');

    await press('Remove: Synthwave');
    expect(status()).toBe('Removed Synthwave.');
    expect(el.querySelector('.rows')).toBeNull();
  });

  it('refuses a link to anything else and says why', async () => {
    await open();
    await save('https://example.com/song', 'Song');

    expect(el.querySelector('#music-link-errors')?.textContent).toContain("isn't a link");
    expect(document.activeElement?.id).toBe('music-link');
    expect(el.querySelector('.rows')).toBeNull();
  });

  it('does not save the same music twice', async () => {
    await open();
    await save('https://youtu.be/4xDzrJKXOOY', 'Synthwave');
    await save('https://www.youtube.com/watch?v=4xDzrJKXOOY', 'Again');

    expect(status()).toBe('You already saved this as Synthwave.');
    expect(el.querySelectorAll('.rows li')).toHaveLength(1);
  });
});
