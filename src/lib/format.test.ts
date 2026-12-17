import { describe, expect, it } from 'vitest';
import { formatCount, initials, normalizeHandle, plural, slugify, uid } from './format';

describe('formatCount', () => {
  it('keeps small numbers as-is', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
  });

  it('formats thousands and millions in Russian', () => {
    expect(formatCount(1_000)).toBe('1 тыс.');
    expect(formatCount(1_500)).toBe('1,5 тыс.');
    expect(formatCount(12_400)).toBe('12,4 тыс.');
    expect(formatCount(1_200_000)).toBe('1,2 млн');
    expect(formatCount(2_000_000)).toBe('2 млн');
  });
});

describe('plural', () => {
  const forms = (value: number) => plural(value, 'работа', 'работы', 'работ');

  it('picks the right form for Russian numerals', () => {
    expect(forms(1)).toBe('работа');
    expect(forms(2)).toBe('работы');
    expect(forms(4)).toBe('работы');
    expect(forms(5)).toBe('работ');
    expect(forms(11)).toBe('работ');
    expect(forms(21)).toBe('работа');
    expect(forms(112)).toBe('работ');
    expect(forms(0)).toBe('работ');
  });
});

describe('initials', () => {
  it('uses at most two words', () => {
    expect(initials('Саша Ким')).toBe('СК');
    expect(initials('NORD')).toBe('N');
    expect(initials('  void lab studio ')).toBe('VL');
  });
});

describe('normalizeHandle', () => {
  it('strips @, spaces and unsupported characters', () => {
    expect(normalizeHandle('  @Void_Lab ')).toBe('void_lab');
    expect(normalizeHandle('Саша Ким')).toBe('');
    expect(normalizeHandle('@@nord.ds!')).toBe('nord.ds');
    expect(normalizeHandle('a'.repeat(40))).toHaveLength(24);
  });
});

describe('slugify', () => {
  it('keeps cyrillic, latin and digits', () => {
    expect(slugify('Тёмный экран 2026')).toBe('тёмный-экран-2026');
    expect(slugify('  ---Acid//Flow---  ')).toBe('acid-flow');
  });
});

describe('uid', () => {
  it('includes the prefix and is unique', () => {
    const first = uid('post');
    const second = uid('post');
    expect(first).toMatch(/^post_[a-z0-9]+$/);
    expect(first).not.toBe(second);
  });
});
