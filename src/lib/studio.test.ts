import { describe, expect, it } from 'vitest';
import {
  ACCENTS,
  DEFAULT_SCREEN,
  WALLPAPERS,
  createTheme,
  defaultTheme,
  getAccent,
  getWallpaper,
  makeScreen,
  readableOn,
  themeAccent,
  wallpaperStyle,
} from './studio';

describe('studio catalogs', () => {
  it('fall back to the first option for unknown ids', () => {
    expect(getAccent('missing')).toBe(ACCENTS[0]);
    expect(getWallpaper('missing')).toBe(WALLPAPERS[0]);
    expect(getAccent('coral').name).toBe('Коралл');
    expect(getWallpaper('dune').name).toBe('Dune');
  });

  it('ships seven gradients without external image files', () => {
    expect(WALLPAPERS).toHaveLength(7);
    expect(WALLPAPERS.every((wallpaper) => wallpaper.background.includes('gradient'))).toBe(true);
    expect(WALLPAPERS.some((wallpaper) => Boolean(wallpaper.image))).toBe(false);
  });
});

describe('makeScreen', () => {
  it('resolves ids into catalog objects', () => {
    const screen = makeScreen('acid', 'lime', 'clock');
    expect(screen.wallpaper.id).toBe('acid');
    expect(screen.accent.id).toBe('lime');
    expect(screen.widget).toBe('clock');
    expect(DEFAULT_SCREEN.wallpaper.id).toBe('carbon');
  });
});

describe('createTheme', () => {
  it('deep-copies screens so editing one never touches the other', () => {
    const home = makeScreen('acid', 'lime', 'battery');
    const theme = createTheme('  Моя тема  ', home);
    expect(theme.home).not.toBe(home);
    expect(theme.home.wallpaper).not.toBe(home.wallpaper);
    theme.home.wallpaper.id = 'noir';
    expect(home.wallpaper.id).toBe('acid');
    expect(theme.lock.wallpaper.id).toBe('acid');
  });

  it('creates a default theme', () => {
    expect(defaultTheme().name).toBe('Новая тема');
    expect(defaultTheme().home.accent.id).toBe('ice');
    expect(defaultTheme().createdAt).toBeGreaterThan(0);
  });

  it('takes its glow colour from the home accent', () => {
    expect(themeAccent(createTheme('x', makeScreen('mint', 'coral')))).toBe('#ff956b');
    expect(themeAccent(undefined)).toBe('#c1ff41');
  });
});

describe('readableOn', () => {
  it('uses dark ink on light accents and white on dark ones', () => {
    expect(readableOn('#d6ff43')).toBe('#14160a');
    expect(readableOn('#fff')).toBe('#14160a');
    expect(readableOn('#0d0f0b')).toBe('#ffffff');
    expect(readableOn('not-a-colour')).toBe('#ffffff');
  });
});

describe('wallpaperStyle', () => {
  it('returns the gradient background', () => {
    expect(wallpaperStyle(getWallpaper('acid')).background).toContain('gradient');
  });

  it('layers an image when a wallpaper provides one', () => {
    const style = wallpaperStyle({ id: 'x', name: 'X', background: 'black', image: '/x.jpg' });
    expect(style.backgroundImage).toContain('/x.jpg');
    expect(style.backgroundSize).toBe('cover');
  });
});
