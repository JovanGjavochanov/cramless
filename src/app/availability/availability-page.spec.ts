// The availability page, used through its real address: typing into the
// inputs and pressing the buttons, then checking the page and the store.
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { AvailabilityStore } from './availability-store';

describe('AvailabilityPage', () => {
  let harness: RouterTestingHarness;

  async function open(): Promise<void> {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
    harness = await RouterTestingHarness.create();
    document.body.append(harness.fixture.nativeElement as HTMLElement); // so focus can be checked
    await harness.navigateByUrl('/availability');
  }

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    (harness.fixture.nativeElement as HTMLElement).remove();
  });

  function page(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function control(id: string): HTMLInputElement | HTMLSelectElement {
    const found = page().querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
    if (!found) {
      throw new Error(`no #${id}`);
    }
    return found;
  }

  function type(id: string, value: string): void {
    const input = control(id);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  async function press(text: string): Promise<void> {
    const button = [...page().querySelectorAll('button')].find(
      (b) => b.textContent?.trim().startsWith(text),
    );
    if (!button) {
      throw new Error(`no button "${text}"`);
    }
    button.click();
    await harness.fixture.whenStable();
  }

  function text(): string {
    return page().textContent?.replace(/\s+/g, ' ') ?? '';
  }

  async function addBlock(day: string, start: string, end: string): Promise<void> {
    type('block-day', day);
    type('block-start', start);
    type('block-end', end);
    await press('Add block');
  }

  it('shows the empty states on a first visit', async () => {
    await open();

    expect(text()).toContain('No free time added yet.');
    expect(text()).toContain('No busy days added.');
    expect(text()).toContain('No university calendar yet.');
  });

  it('adds a block, lists it with the weekly total and says so', async () => {
    await open();

    await addBlock('tue', '18:00', '20:30');

    expect(TestBed.inject(AvailabilityStore).blocks()).toMatchObject([
      { weekday: 'tue', start: '18:00', end: '20:30' },
    ]);
    expect(text()).toContain('Tuesday 18:00–20:30');
    expect(text()).toContain('2.5 hours a week in total.');
    expect(page().querySelector('[role="status"]')?.textContent).toBe(
      'Added Tuesday 18:00–20:30.',
    );
    // The times are cleared for the next block, without errors for the empty fields.
    expect(control('block-start').value).toBe('');
    expect(page().querySelector('#block-start-errors')?.textContent?.trim()).toBe('');
  });

  it('refuses an overlapping block and focuses the field to fix', async () => {
    await open();
    await addBlock('sat', '10:00', '14:00');

    await addBlock('sat', '13:00', '15:00');

    expect(page().querySelector('#block-end-errors')?.textContent?.trim()).toBe(
      'This overlaps Saturday 10:00–14:00.',
    );
    expect(document.activeElement).toBe(control('block-end'));
    expect(TestBed.inject(AvailabilityStore).blocks()).toHaveLength(1);
  });

  it('refuses a block past midnight', async () => {
    await open();

    await addBlock('fri', '22:00', '01:00');

    expect(page().querySelector('#block-end-errors')?.textContent).toContain(
      "A block can't run past midnight",
    );
    expect(TestBed.inject(AvailabilityStore).blocks()).toEqual([]);
  });

  it('removes a block and moves focus to the section heading', async () => {
    await open();
    await addBlock('mon', '09:00', '10:00');

    await press('Remove');

    expect(TestBed.inject(AvailabilityStore).blocks()).toEqual([]);
    expect(document.activeElement).toBe(page().querySelector('#blocks-heading'));
    expect(text()).toContain('Removed Monday 09:00–10:00.');
  });

  it('adds a busy day with a reason, and refuses the same day twice', async () => {
    await open();
    type('busy-date', '2026-12-20');
    type('busy-reason', '  Family lunch ');
    await press('Add busy day');

    expect(TestBed.inject(AvailabilityStore).busyDays()).toEqual([
      { date: '2026-12-20', reason: 'Family lunch' },
    ]);
    expect(text()).toContain('Sunday 20 December 2026 · Family lunch');

    type('busy-date', '2026-12-20');
    await press('Add busy day');
    expect(page().querySelector('#busy-date-errors')?.textContent?.trim()).toBe(
      'This day is already on the list.',
    );
  });

  it('needs a date for a busy day', async () => {
    await open();

    await press('Add busy day');

    expect(page().querySelector('#busy-date-errors')?.textContent?.trim()).toBe('Choose the day.');
    expect(document.activeElement).toBe(control('busy-date'));
  });

  it('lists the university calendar from the preset', async () => {
    await open();
    TestBed.inject(AvailabilityStore).setCalendar([
      { name: 'Winter break', kind: 'break', start: '2026-12-25', end: '2027-01-08' },
      { name: 'St. Clement of Ohrid', kind: 'holiday', start: '2026-12-08', end: '2026-12-08' },
    ]);
    await harness.fixture.whenStable();

    const items = [...page().querySelectorAll('#university-heading ~ ul li')].map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(items).toEqual([
      'St. Clement of Ohrid · Holiday · 8 Dec 2026',
      'Winter break · Break · 25 Dec 2026 – 8 Jan 2027',
    ]);
  });

  it('saves a daily limit, refuses quarter hours, and removes it when emptied', async () => {
    await open();
    expect(text()).toContain('Now: no limit');

    type('daily-limit', '2.25');
    await press('Save limit');
    expect(text()).toContain('Use whole or half hours, like 3 or 3.5.');
    expect(document.activeElement?.id).toBe('daily-limit');

    type('daily-limit', '3.5');
    await press('Save limit');
    expect(text()).toContain('Now: at most 3.5 hours a day');
    expect(text()).toContain('Saved: at most 3.5 hours a day.');

    type('daily-limit', '');
    await press('Save limit');
    expect(text()).toContain('Now: no limit');
    expect(text()).toContain('Removed the daily limit.');
  });

  it('refuses a daily limit out of range', async () => {
    await open();

    type('daily-limit', '20');
    await press('Save limit');

    expect(text()).toContain('Enter from 0.5 to 16 hours, or leave it empty for no limit.');
    expect(text()).toContain('Now: no limit');
  });
});
