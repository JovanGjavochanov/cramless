import { TestBed } from '@angular/core/testing';
import { ParseResult } from './parse-result';
import { StorageService } from './storage';

/** A tiny parser for the tests: accepts a list of numbers. */
function parseNumbers(data: unknown): ParseResult<number[]> {
  return Array.isArray(data) && data.every((item) => typeof item === 'number')
    ? { ok: true, value: data }
    : { ok: false, errors: ['expected a list of numbers'] };
}

describe('StorageService', () => {
  let storage: StorageService;

  beforeEach(() => {
    localStorage.clear();
    storage = TestBed.inject(StorageService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports "missing" on a first visit', () => {
    expect(storage.read('scores', parseNumbers)).toEqual({ status: 'missing' });
  });

  it('reads back what it wrote, under a versioned key', () => {
    expect(storage.write('scores', [1, 2, 3])).toBe(true);

    expect(localStorage.getItem('cramless.v1.scores')).toBe('[1,2,3]');
    expect(storage.read('scores', parseNumbers)).toEqual({ status: 'ok', value: [1, 2, 3] });
  });

  it('reports text that is not JSON as corrupt and keeps a copy of it', () => {
    localStorage.setItem('cramless.v1.scores', '[1, 2');

    expect(storage.read('scores', parseNumbers)).toEqual({
      status: 'corrupt',
      errors: ['the saved data is not valid JSON'],
    });
    expect(localStorage.getItem('cramless.v1.scores.broken')).toBe('[1, 2');
  });

  it('reports JSON that fails the check as corrupt, with the parser errors', () => {
    localStorage.setItem('cramless.v1.scores', '["a"]');

    expect(storage.read('scores', parseNumbers)).toEqual({
      status: 'corrupt',
      errors: ['expected a list of numbers'],
    });
    expect(localStorage.getItem('cramless.v1.scores.broken')).toBe('["a"]');
  });

  it('reports "unavailable" instead of throwing when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    expect(storage.read('scores', parseNumbers)).toEqual({ status: 'unavailable' });
  });

  it('returns false instead of throwing when storage is full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    expect(storage.write('scores', [1])).toBe(false);
  });
});
