import { describe, expect, it } from 'vitest';
import { createInitialData } from './seed';

describe('createInitialData', () => {
  const data = createInitialData();

  it('creates a consistent community snapshot', () => {
    expect(data.users.length).toBeGreaterThanOrEqual(7);
    expect(data.posts.length).toBeGreaterThanOrEqual(16);
    expect(new Set(data.users.map((user) => user.id)).size).toBe(data.users.length);
    expect(new Set(data.users.map((user) => user.handle)).size).toBe(data.users.length);
    expect(new Set(data.posts.map((post) => post.id)).size).toBe(data.posts.length);
  });

  it('links every post to an existing author and covers all media kinds', () => {
    const userIds = new Set(data.users.map((user) => user.id));
    for (const post of data.posts) {
      expect(userIds.has(post.authorId)).toBe(true);
      expect(post.title.length).toBeGreaterThan(0);
      expect(post.tags.length).toBeGreaterThan(0);
      expect(post.createdAt).toBeLessThanOrEqual(Date.now());
    }
    expect(data.posts.some((post) => post.theme)).toBe(true);
    expect(data.posts.some((post) => post.image)).toBe(true);
    expect(data.posts.some((post) => post.wallpaper)).toBe(true);
    expect(data.posts.every((post) => Boolean(post.theme || post.image || post.wallpaper))).toBe(true);
  });

  it('starts with the current user and a valid personal collection', () => {
    expect(data.users.some((user) => user.id === 'me' && user.handle === 'you')).toBe(true);
    const postIds = new Set(data.posts.map((post) => post.id));
    const userIds = new Set(data.users.map((user) => user.id));
    expect(data.likes.every((id) => postIds.has(id))).toBe(true);
    expect(data.saves.every((id) => postIds.has(id))).toBe(true);
    expect(data.follows.every((id) => userIds.has(id))).toBe(true);
    expect(data.themes).toEqual([]);
    expect(new Set(data.likes).size).toBe(data.likes.length);
    expect(new Set(data.saves).size).toBe(data.saves.length);
    expect(new Set(data.follows).size).toBe(data.follows.length);
  });

  it('returns a fresh copy each time', () => {
    const next = createInitialData();
    next.posts[0].title = 'mutated';
    expect(data.posts[0].title).not.toBe('mutated');
  });
});
