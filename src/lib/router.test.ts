import { describe, expect, it } from 'vitest';
import { authorPath, parseRoute, postPath } from './router';

describe('parseRoute', () => {
  it('reads the main sections', () => {
    expect(parseRoute('')).toEqual({ name: 'feed' });
    expect(parseRoute('#')).toEqual({ name: 'feed' });
    expect(parseRoute('#/studio')).toEqual({ name: 'studio' });
    expect(parseRoute('#/saved')).toEqual({ name: 'saved' });
    expect(parseRoute('#/authors')).toEqual({ name: 'authors' });
  });

  it('reads authors, posts and encoded handles', () => {
    expect(parseRoute('#/u/you')).toEqual({ name: 'author', handle: 'you' });
    expect(parseRoute('#/u/%D0%B0%D0%B2%D1%82%D0%BE%D1%80')).toEqual({ name: 'author', handle: 'автор' });
    expect(parseRoute('#/p/post_123')).toEqual({ name: 'post', id: 'post_123' });
    expect(parseRoute('#/p/post_123?from=feed')).toEqual({ name: 'post', id: 'post_123' });
  });

  it('falls back to notfound for unknown or incomplete paths', () => {
    expect(parseRoute('#/nope')).toEqual({ name: 'notfound' });
    expect(parseRoute('#/u')).toEqual({ name: 'notfound' });
    expect(parseRoute('#/p')).toEqual({ name: 'notfound' });
    expect(parseRoute('#/studio/extra')).toEqual({ name: 'studio' });
  });
});

describe('path helpers', () => {
  it('builds post and author paths', () => {
    expect(postPath('post_1')).toBe('/p/post_1');
    expect(authorPath('void lab')).toBe('/u/void%20lab');
  });
});
