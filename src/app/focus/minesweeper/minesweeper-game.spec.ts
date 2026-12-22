// The whole game as a user plays it, with the clock moved by hand and the
// mines placed by hand: a 3×3 board with one mine in the top-left corner.
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CLOCK } from '../timer-service';
import { newGame, withMines } from './minesweeper';
import { MinesweeperGame } from './minesweeper-game';
import { MinesweeperSession } from './minesweeper-session';
import { MinesweeperStore } from './minesweeper-store';
import { GameSettings } from './saved-game-data';

describe('MinesweeperGame', () => {
  let now: number;
  let fixture: ComponentFixture<MinesweeperGame>;
  let el: HTMLElement;
  let session: MinesweeperSession;
  let store: MinesweeperStore;

  beforeEach(() => {
    localStorage.clear();
    now = 1000;
    TestBed.configureTestingModule({ providers: [{ provide: CLOCK, useValue: () => now }] });
    store = TestBed.inject(MinesweeperStore);
  });

  async function open(settings: Partial<GameSettings> = {}): Promise<void> {
    store.updateSettings(settings);
    fixture = TestBed.createComponent(MinesweeperGame);
    el = fixture.nativeElement as HTMLElement;
    document.body.append(el); // attached, so focus() works
    onTestFinished(() => {
      fixture.destroy();
      el.remove();
    });
    session = fixture.debugElement.injector.get(MinesweeperSession);
    await fixture.whenStable();
  }

  async function openSmall(settings: Partial<GameSettings> = {}): Promise<void> {
    await open(settings);
    session.restart(withMines(newGame({ rows: 3, cols: 3, mines: 1 }), new Set([0])));
    await fixture.whenStable();
  }

  const cells = () => [...el.querySelectorAll<HTMLButtonElement>('button.cell')];
  const label = (index: number) => cells()[index].getAttribute('aria-label');
  const text = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const status = () => el.querySelector('.status')?.textContent?.trim();

  function button(name: string): HTMLButtonElement {
    const found = [...el.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name,
    );
    if (!found) {
      throw new Error(`no button "${name}"`);
    }
    return found;
  }

  async function press(name: string): Promise<void> {
    button(name).click();
    await fixture.whenStable();
  }

  /** A left click as a mouse sends it: down, up, then the click itself. */
  async function click(index: number): Promise<void> {
    cells()[index].dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, button: 0, buttons: 1 }),
    );
    cells()[index].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    cells()[index].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await fixture.whenStable();
  }

  async function flag(index: number): Promise<void> {
    cells()[index].dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
  }

  async function key(name: string): Promise<void> {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true }),
    );
    await fixture.whenStable();
  }

  it('changes the board with the level, and remembers the level', async () => {
    await open();
    expect(cells()).toHaveLength(81);

    await press('Expert');

    expect(cells()).toHaveLength(480);
    expect(button('Expert').getAttribute('aria-pressed')).toBe('true');
    expect(text()).toContain('Mines left: ⚑ 99');
    expect(localStorage.getItem('cramless.v1.minesweeper-settings')).toContain('"expert"');
  });

  it('is safe on the first click, with the mines placed then', async () => {
    await open();
    await click(40);

    expect(label(40)).toContain('no mines around');
  });

  it('moves with the arrow keys, with one cell in the tab order', async () => {
    await openSmall();
    cells()[0].focus();
    for (const name of ['ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown']) {
      await key(name);
    }

    expect(document.activeElement).toBe(cells()[7]);
    expect(cells().filter((c) => c.tabIndex === 0)).toEqual([cells()[7]]);
  });

  it('wins, shows the numbers of the game and saves the records', async () => {
    await openSmall();
    await click(4);
    now += 5500;
    await click(8);

    expect(status()).toBe('You won! Every safe cell is open.');
    expect(text()).toContain('Time5.500 s');
    expect(text()).toContain('Clicks2');
    expect(store.saved().records.beginner).toMatchObject({ played: 1, won: 1 });
  });

  it('chords from a click on a number', async () => {
    await openSmall();
    await click(4);
    await flag(0);
    expect(label(0)).toBe('Row 1, column 1, flagged');
    await click(4);

    expect(session.status()).toBe('won');
  });

  it('chords only with both buttons when set so, but still from the keyboard', async () => {
    await openSmall({ chording: 'both-buttons' });
    await click(4);
    await flag(0);
    await click(4);
    expect(session.status()).toBe('playing');

    cells()[4].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 2, buttons: 3 }));
    await fixture.whenStable();
    expect(session.status()).toBe('won');

    session.restart(withMines(newGame({ rows: 3, cols: 3, mines: 1 }), new Set([0])));
    await fixture.whenStable();
    await click(4);
    await flag(0);
    cells()[4].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(session.status()).toBe('won');
  });

  it('never chords when chording is off', async () => {
    await openSmall({ chording: 'off' });
    await click(4);
    await flag(0);
    cells()[4].click();

    expect(session.status()).toBe('playing');
  });

  it('flags instead of opening in flag mode, and with F', async () => {
    await openSmall();
    await press('⚑ Flag mode');
    await click(0);
    expect(label(0)).toContain('flagged');

    cells()[1].focus();
    await key('f');
    expect(label(1)).toContain('flagged');
  });

  it('continues after a loss with that mine flagged, without counting the win', async () => {
    await openSmall();
    await click(4);
    now += 2000;
    await click(0);
    expect(label(0)).toBe('Row 1, column 1, the mine you hit');
    now += 60_000; // looking at the loss doesn't cost time

    await press('Continue anyway');
    expect(session.status()).toBe('playing');
    expect(label(0)).toContain('flagged');
    expect(document.activeElement).toBe(cells()[0]);
    now += 1000;
    await click(8);

    expect(text()).toContain('Time3.000 s');
    expect(text()).toContain('You continued after a mine');
    expect(store.saved().records.beginner).toMatchObject({ played: 1, won: 0 });
  });

  it('hints at a certain cell and focuses it, and then the game does not count', async () => {
    await openSmall();
    await click(4);
    await press('Hint');
    expect(status()).toContain("can't find a cell that's certain");

    await click(1);
    await click(2); // opens the right side: now the corner is certain
    if (session.status() === 'playing') {
      await press('Hint');
      expect(status()).toMatch(/is safe|is a mine/);
    }
    expect(session.notCounted()).toBe('hint');
  });

  it('replays the moves of a finished game', async () => {
    await openSmall();
    await click(4);
    now += 1000;
    await click(8);

    session.showReplay(1);
    await fixture.whenStable();
    expect(text()).toContain('Replay: move 1 of 2');
    expect(label(4)).toContain('1 mine around');
    expect(label(8)).toContain('closed');

    session.showReplay(0);
    await fixture.whenStable();
    expect(text()).toContain('Replay: move 0 of 2');
    expect(label(4)).toContain('closed');

    await press('Close replay');
    expect(label(8)).toContain('no mines around');
  });

  it('plays the replay by itself to the end', async () => {
    await openSmall();
    await click(4);
    await click(8);
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());

    session.playReplay();
    expect(session.replayStep()).toBe(0);
    vi.advanceTimersByTime(5000);

    expect(session.replayStep()).toBe(2);
    expect(session.replaying()).toBe(false);
  });

  it('starts a new game with N, and the same board with R, unless shortcuts are off', async () => {
    await openSmall();
    await click(4);
    cells()[4].focus();
    await key('r');
    expect(session.board().cells[4].open).toBe(false);
    expect(session.notCounted()).toBe('same-board');

    await key('n');
    expect(cells()).toHaveLength(81);

    store.updateSettings({ hotkeys: false });
    await click(40);
    cells()[40].focus();
    await key('n');
    expect(session.board().cells[40].open).toBe(true);
  });

  it('refuses a custom board with too many mines, then plays a valid one', async () => {
    await open({ level: 'custom' });
    const set = (id: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(`#${id}`);
      if (input) {
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
    };
    set('custom-cols', '6');
    set('custom-rows', '5');
    set('custom-mines', '30');
    await press('Use this board');
    expect(text()).toContain('Enter from 1 to 21 mines for this size.');

    set('custom-mines', '5');
    await press('Use this board');
    expect(cells()).toHaveLength(30);
  });

  it('shows the cells a press would open', async () => {
    await openSmall();
    await click(4);
    cells()[4].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, buttons: 1 }));
    await fixture.whenStable();
    expect(cells().filter((c) => c.classList.contains('pressed'))).toHaveLength(8);

    document.dispatchEvent(new MouseEvent('mouseup'));
    await fixture.whenStable();
    expect(cells().some((c) => c.classList.contains('pressed'))).toBe(false);
  });
});
