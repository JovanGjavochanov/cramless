import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MusicDock } from './music-dock';

const FOUND = [
  { kind: 'video', id: 'aaaaaaaaaaa', name: 'First song', channel: 'Band' },
  { kind: 'video', id: 'bbbbbbbbbbb', name: 'Second song', channel: 'Band' },
];

describe('MusicDock', () => {
  let fixture: ComponentFixture<MusicDock>;
  let el: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
  });

  /** Opens the dock, attached to the page (focus only works there). */
  async function open(): Promise<void> {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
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

  const toggle = () => el.querySelector<HTMLButtonElement>('[aria-controls="music-panel"]')!;
  const player = () => el.querySelector('iframe');
  const status = () => el.querySelector('[role="status"]')?.textContent;
  const alert = () => el.querySelector('[role="alert"]')?.textContent;
  const choices = () => el.querySelector<HTMLElement>('.choose')!;

  async function press(name: string): Promise<void> {
    const button = [...el.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name,
    );
    if (!button) {
      throw new Error(`No button "${name}"`);
    }
    button.click();
    await vi.waitFor(() => fixture.detectChanges());
  }

  /** Types and presses Search. Returns the request, not answered yet. */
  async function search(text: string) {
    const input = el.querySelector<HTMLInputElement>('#music-search')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await press('Search');
    return vi.waitFor(() => {
      fixture.detectChanges();
      return http.expectOne((request) => request.url === '/api/music');
    });
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('loads nothing from YouTube until something is chosen', async () => {
    await open();
    expect(player()).toBeNull();

    await press('Lofi');

    expect(player()?.src).toBe('https://www.youtube-nocookie.com/embed/n61ULEU7CO0?autoplay=1');
    expect(player()?.title).toBe('YouTube player: Lofi');
  });

  it('keeps the same player when closed, small but still on the screen', async () => {
    await open();
    await press('Lofi');
    const before = player();

    await press('Close music');
    expect(player()).toBe(before);
    expect(el.querySelector<HTMLElement>('#music-panel')!.hidden).toBe(false);
    expect(choices().hidden).toBe(true);

    await press('Music');
    expect(player()).toBe(before);
    expect(choices().hidden).toBe(false);
  });

  it('can be stopped from the small player', async () => {
    await open();
    await press('Lofi');
    await press('Close music');

    await press('Stop');

    expect(player()).toBeNull();
    expect(el.querySelector<HTMLElement>('#music-panel')!.hidden).toBe(true);
    expect(document.activeElement).toBe(toggle());
  });

  describe('the small player', () => {
    const grip = () => el.querySelector<HTMLElement>('.move')!;
    const place = () => {
      const { style } = el.querySelector<HTMLElement>('#music-panel')!;
      return [Number(style.getPropertyValue('--x')), Number(style.getPropertyValue('--y'))];
    };
    const width = () =>
      el.querySelector<HTMLElement>('#music-panel')!.style.getPropertyValue('--video-width');

    beforeEach(async () => {
      // jsdom has no layout, so without this the screen would be 0 wide.
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
      onTestFinished(() => void vi.restoreAllMocks());
      await open();
      await press('Lofi');
      await press('Close music');
      for (const target of [grip(), ...el.querySelectorAll('app-player-edges div')]) {
        target.setPointerCapture = () => undefined; // jsdom doesn't have it
      }
    });

    /** Sends a pointer event at a position and a moment (in milliseconds). */
    function pointer(type: string, x: number, y: number, time: number, target = grip()): void {
      const event = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true });
      Object.defineProperty(event, 'timeStamp', { value: time });
      target.dispatchEvent(event);
      fixture.detectChanges();
    }

    it('stays where it was dragged', () => {
      pointer('pointerdown', 900, 700, 0);
      pointer('pointermove', 600, 400, 1000);
      pointer('pointerup', 600, 400, 1500);

      const [x, y] = place();
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(1);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(1);
    });

    it('goes on to the corner after a flick', () => {
      pointer('pointerdown', 900, 700, 0);
      pointer('pointermove', 860, 660, 30);
      pointer('pointerup', 820, 620, 60);
      expect(place()).toEqual([0, 0]);
      expect(el.querySelector('#music-panel')!.classList).toContain('sliding');
    });

    it('follows nothing after the pointer was cancelled', () => {
      pointer('pointerdown', 900, 700, 0);
      pointer('pointercancel', 900, 700, 10);
      pointer('pointermove', 100, 100, 20);
      expect(place()).toEqual([1, 1]);
    });

    it('does not move after a click, so a wrong click is harmless', () => {
      pointer('pointerdown', 900, 700, 0);
      pointer('pointerup', 900, 700, 80);
      grip().click();
      fixture.detectChanges();
      expect(place()).toEqual([1, 1]);
    });

    it('moves with the arrow keys', () => {
      grip().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      fixture.detectChanges();
      expect(place()[0]).toBeLessThan(1);
      expect(place()[1]).toBe(1);
    });

    it('can be resized by dragging an edge, like a window', () => {
      // 204 × 240 pixels, in the bottom right corner of a screen of 1024 × 768.
      vi.spyOn(el.querySelector('#music-panel')!, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(812, 472, 204, 240),
      );
      const left = el.querySelector<HTMLElement>('app-player-edges .left:not(.top, .bottom)')!;
      pointer('pointerdown', 810, 600, 0, left);
      pointer('pointermove', 710, 600, 20, left);
      expect(width()).toBe('300px');
      expect(place()).toEqual([1, 1]); // the right edge stayed

      pointer('pointerup', 710, 600, 40, left);
      pointer('pointermove', 500, 600, 60, left);
      expect(width()).toBe('300px');
    });

    it('gets bigger and smaller, and stops at the smallest YouTube allows', async () => {
      expect(width()).toBe('200px');
      await press('Bigger player');
      expect(width()).toBe('280px');
      await press('Smaller player');
      await press('Smaller player');
      expect(width()).toBe('200px');
    });

    it('is the same player after moving and resizing, and keeps its place', async () => {
      const before = player();
      pointer('pointerdown', 900, 700, 0);
      pointer('pointermove', 700, 700, 50);
      pointer('pointerup', 700, 700, 50);
      await press('Bigger player');
      await press('Music');
      await press('Close music');

      expect(player()).toBe(before);
      expect(place()).toEqual([0, 1]);
      expect(width()).toBe('280px');
    });
  });

  it('makes a new frame for other music, so Back still goes to the last page', async () => {
    await open();
    await press('Lofi');
    const before = player();

    await press('Piano');

    expect(player()).not.toBe(before);
    expect(el.querySelectorAll('iframe')).toHaveLength(1);
  });

  it('closes with Escape and gives the focus back to the button', async () => {
    await open();
    el.querySelector<HTMLElement>('.chips button')!.focus();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await settle();

    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle());
  });

  it('finds a song by name and plays it', async () => {
    await open();
    const request = await search('  First SONG ');
    expect(status()).toBe('Searching…');
    expect(request.request.params.get('q')).toBe('first song');
    expect(request.request.params.get('kind')).toBe('video');

    request.flush(FOUND);
    await settle();
    expect(status()).toBe('2 results for "First SONG".');

    await press('Play: Second song');
    expect(player()?.src).toContain('/embed/bbbbbbbbbbb?');
  });

  it('searches for playlists too', async () => {
    await open();
    el.querySelector<HTMLInputElement>('input[value="playlist"]')!.click();
    const request = await search('study');
    expect(request.request.params.get('kind')).toBe('playlist');

    request.flush([]);
    await settle();
    expect(status()).toContain('Nothing found for "study"');
  });

  it('does not search for nothing', async () => {
    await open();
    await press('Search');
    await settle();

    http.expectNone('/api/music');
    expect(el.querySelector('#music-search-errors')?.textContent).toContain('Type the name');
  });

  it('says when the search failed, and when the day is used up', async () => {
    await open();
    (await search('one')).flush('', { status: 502, statusText: 'Bad gateway' });
    await settle();
    expect(alert()).toContain("didn't work");

    (await search('two')).flush('', { status: 429, statusText: 'Too many' });
    await settle();
    expect(alert()).toContain('used up');
  });

  it('saves a result for the next visit, and removes it', async () => {
    await open();
    (await search('song')).flush(FOUND);
    await settle();
    await press('Save: First song');

    // A reload: new stores, the same storage.
    el.remove();
    TestBed.resetTestingModule();
    await open();
    await press('Play: First song');
    expect(player()?.src).toContain('/embed/aaaaaaaaaaa?');

    await press('Remove: First song');
    expect(el.querySelector('#own-music')).toBeNull();
    expect(localStorage.getItem('cramless.v1.music')).toBe('[]');
  });
});
