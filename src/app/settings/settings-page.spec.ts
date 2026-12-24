// The settings page through its real address: the download, the file picker
// and the two-step delete, the way a person would use them.
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import presetFile from '../../../public/presets/uacs-cs-sem5.json';
import { routes } from '../app.routes';
import { TODAY } from '../core/today';
import { CourseStore } from '../courses/course-store';

describe('SettingsPage', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: TODAY, useValue: '2026-12-14' }],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/settings');
    document.body.append(harness.fixture.nativeElement as HTMLElement); // so focus can be checked
  });

  afterEach(() => {
    (harness.fixture.nativeElement as HTMLElement).remove();
    vi.restoreAllMocks();
  });

  function page(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function button(name: string): HTMLButtonElement {
    const found = [...page().querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === name,
    );
    if (!found) {
      throw new Error(`no button "${name}"`);
    }
    return found;
  }

  function status(): string {
    return page().querySelector('[role="status"]')?.textContent?.trim() ?? '';
  }

  /** Chooses a file in the picker, as the browser does: sets `files` and fires `change`. */
  async function choose(name: string, text: string): Promise<void> {
    const input = page().querySelector<HTMLInputElement>('#backup-file')!;
    Object.defineProperty(input, 'files', {
      value: [new File([text], name, { type: 'application/json' })],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() =>
      expect(page().textContent).toMatch(/Replace your current data|can't be restored/),
    );
    await harness.fixture.whenStable();
  }

  /** Chooses a good file and says yes. */
  async function restore(name: string, text: string): Promise<void> {
    await choose(name, text);
    button('Yes, replace my data').click();
    await harness.fixture.whenStable();
  }

  it('switches between light, dark and the device setting', () => {
    const radio = (value: string) => page().querySelector<HTMLInputElement>(`[value="${value}"]`)!;
    expect(radio('system').checked).toBe(true);

    radio('dark').click();
    TestBed.tick();
    expect(document.documentElement.style.colorScheme).toBe('dark');

    radio('system').click();
    TestBed.tick();
    expect(document.documentElement.style.colorScheme).toBe('');
  });

  it('downloads a dated backup file of everything', async () => {
    const createUrl = vi.fn((_blob: Blob) => 'blob:backup');
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    button('Download a backup').click();
    await harness.fixture.whenStable();

    expect(click).toHaveBeenCalled();
    const text = await createUrl.mock.calls[0][0].text();
    expect(JSON.parse(text)).toMatchObject({ version: 1, name: 'Cramless backup, 2026-12-14' });
    expect(status()).toBe('Downloaded cramless-backup-2026-12-14.json.');
  });

  it('restores a backup file and says what came back', async () => {
    await restore('uacs.json', JSON.stringify(presetFile));

    expect(TestBed.inject(CourseStore).courses()).toHaveLength(5);
    expect(status()).toMatch(/^Restored 5 courses and \d+ projects? from uacs\.json\.$/);
    expect(page().querySelector('[role="alert"]')).toBeNull();
    expect(document.activeElement?.id).toBe('backup-file');
  });

  it('asks before replacing anything, and cancel keeps the current data', async () => {
    await restore('uacs.json', JSON.stringify(presetFile));

    await choose(
      'empty.json',
      JSON.stringify({ ...presetFile, courses: [], projects: [], timetable: [] }),
    );
    expect(page().textContent).toContain('Replace your current data with empty.json?');
    expect(document.activeElement?.textContent?.trim()).toBe('Yes, replace my data');
    expect(TestBed.inject(CourseStore).courses()).toHaveLength(5);

    button('Cancel').click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(CourseStore).courses()).toHaveLength(5);
    expect(status()).toBe('Nothing was changed.');
    expect(page().textContent).not.toContain('Replace your current data');
    expect(document.activeElement?.id).toBe('backup-file');
  });

  it("says so when the restored data couldn't be saved", async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    await restore('uacs.json', JSON.stringify(presetFile));

    expect(page().querySelector('[role="alert"]')?.textContent).toContain("couldn't be saved");
    expect(status()).toBe('');
  });

  it('takes back the question when the next file is broken', async () => {
    await choose('uacs.json', JSON.stringify(presetFile));
    await choose('notes.json', '{ "version": 1 }');
    await vi.waitFor(() => {
      TestBed.tick();
      expect(page().textContent).not.toContain('Replace your current data');
    });

    expect(page().querySelector('#import-errors')).not.toBeNull();
  });

  it('refuses a broken file, lists why, and changes nothing', async () => {
    await choose('notes.json', '{ "version": 1 }');

    const alert = page().querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain("That file can't be restored, so nothing was changed.");
    expect(alert).toContain('courses: expected a list');
    expect(page().querySelector('#backup-file')?.getAttribute('aria-describedby')).toBe(
      'import-errors',
    );
    expect(TestBed.inject(CourseStore).courses()).toEqual([]);
  });

  it('asks before deleting, and cancel keeps everything', async () => {
    await restore('uacs.json', JSON.stringify(presetFile));

    button('Delete all data').click();
    await harness.fixture.whenStable();
    expect(document.activeElement?.textContent?.trim()).toBe('Yes, delete everything');

    button('Cancel').click();
    await harness.fixture.whenStable();
    expect(document.activeElement?.textContent?.trim()).toBe('Delete all data');
    expect(TestBed.inject(CourseStore).courses()).toHaveLength(5);
  });

  it('deletes everything once confirmed, and says so', async () => {
    await restore('uacs.json', JSON.stringify(presetFile));

    button('Delete all data').click();
    await harness.fixture.whenStable();
    button('Yes, delete everything').click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(CourseStore).courses()).toEqual([]);
    expect(status()).toBe('All your data was deleted.');
    expect(document.activeElement?.textContent?.trim()).toBe('Delete all data');
  });

  describe('clears what a restore left on the page when everything is deleted', () => {
    async function deleteEverything(): Promise<void> {
      button('Delete all data').click();
      await harness.fixture.whenStable();
      button('Yes, delete everything').click();
      await harness.fixture.whenStable();
    }

    it('an open question', async () => {
      await choose('uacs.json', JSON.stringify(presetFile));
      await deleteEverything();
      expect(page().querySelector('#restore-question')).toBeNull();
    });

    it('the errors of a broken file', async () => {
      await choose('notes.json', '{ "version": 1 }');
      expect(page().querySelector('[role="alert"]')).not.toBeNull();
      await deleteEverything();
      expect(page().querySelector('[role="alert"]')).toBeNull();
    });

    it("the message that it couldn't be saved", async () => {
      const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });
      await restore('uacs.json', JSON.stringify(presetFile));
      expect(page().querySelector('[role="alert"]')).not.toBeNull();
      full.mockRestore();
      await deleteEverything();
      expect(page().querySelector('[role="alert"]')).toBeNull();
    });
  });
});
