import { describe, expect, it } from 'vitest';
import { pageParams, resolveCorrelationId, slugify, toErrorResponse } from './index.js';

describe('slugify', () => {
  it('normalises names into URL-safe slugs', () => {
    expect(slugify('  Café Ünïcode & Sons!  ')).toBe('cafe-unicode-sons');
    expect(slugify('already-a-slug')).toBe('already-a-slug');
  });

  it('never leaves a trailing hyphen after truncation', () => {
    expect(slugify('abcd efgh', 5)).toBe('abcd');
  });

  it('returns an empty string when nothing usable remains', () => {
    expect(slugify('!!!')).toBe('');
  });
});

describe('pageParams', () => {
  it('defaults and clamps', () => {
    expect(pageParams()).toEqual({ page: 1, pageSize: 20, skip: 0, take: 20 });
    expect(pageParams(3, 10)).toEqual({ page: 3, pageSize: 10, skip: 20, take: 10 });
    expect(pageParams(-1, 5000)).toMatchObject({ page: 1, pageSize: 100 });
    expect(pageParams(Number.NaN, 0)).toMatchObject({ page: 1, pageSize: 20 });
  });
});

describe('resolveCorrelationId', () => {
  it('keeps well-formed incoming IDs and replaces anything else', () => {
    expect(resolveCorrelationId('req-12345678')).toBe('req-12345678');
    expect(resolveCorrelationId('bad id\nwith newline')).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveCorrelationId(undefined)).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('toErrorResponse', () => {
  it('omits absent optional fields', () => {
    expect(toErrorResponse('NOT_FOUND', 'Nope')).toEqual({
      error: { code: 'NOT_FOUND', message: 'Nope' },
    });
  });
});
