// The board as a user plays it: with the keyboard, flags, and what's read out.
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MinesweeperBoard } from './minesweeper-board';
import { newGame, withMines } from './minesweeper';

describe('MinesweeperBoard', () => {
  let fixture: ComponentFixture<MinesweeperBoard>;
  let el: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(MinesweeperBoard);
    el = fixture.nativeElement as HTMLElement;
    document.body.append(el); // attached, so focus() works
    onTestFinished(() => el.remove());
    // 3×3 with one mine in the top-left corner, placed by hand instead of at random.
    fixture.componentInstance.game.set(withMines(newGame(3, 3, 1), new Set([0])));
    await fixture.whenStable();
  });

  function cells(): HTMLButtonElement[] {
    return [...el.querySelectorAll<HTMLButtonElement>('button.cell')];
  }

  async function key(name: string): Promise<void> {
    (document.activeElement as HTMLElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true }),
    );
    await fixture.whenStable();
  }

  it('puts only one cell in the tab order, and moves it with the arrow keys', async () => {
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1);

    cells()[0].focus();
    await key('ArrowRight');
    await key('ArrowDown');
    await key('ArrowDown');
    await key('ArrowDown'); // stays on the last row

    expect(document.activeElement).toBe(cells()[7]);
    expect(cells()[7].tabIndex).toBe(0);
    expect(cells()[0].tabIndex).toBe(-1);
  });

  it('opens a cell with Enter (a button click) and says what it shows', async () => {
    cells()[8].focus();
    cells()[8].click();
    await fixture.whenStable();

    expect(cells()[8].getAttribute('aria-label')).toBe('Row 3, column 3, no mines around');
    expect(cells()[4].getAttribute('aria-label')).toBe('Row 2, column 2, 1 mine around');
    expect(cells()[0].getAttribute('aria-label')).toBe('Row 1, column 1, closed');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('You won!');
  });

  it('flags the focused cell with F, and counts it', async () => {
    cells()[0].focus();
    await key('f');

    expect(cells()[0].getAttribute('aria-label')).toBe('Row 1, column 1, flagged');
    expect(el.textContent).toContain('Mines left: 0');
  });

  it('flags instead of opening in flag mode', async () => {
    const flagMode = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Flag mode'),
    );
    flagMode?.click();
    await fixture.whenStable();
    cells()[0].click();
    await fixture.whenStable();

    expect(flagMode?.getAttribute('aria-pressed')).toBe('true');
    expect(cells()[0].getAttribute('aria-label')).toContain('flagged');
  });

  it('shows the loss and starts a new game', async () => {
    cells()[0].click();
    await fixture.whenStable();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Boom');

    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('New game'))?.click();
    await fixture.whenStable();

    expect(cells()).toHaveLength(64);
    expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
  });
});
