import type { CSSProperties } from 'react';
import type { Accent, ScreenConfig, StudioTheme, Wallpaper, WidgetId } from '../types';

export const ACCENTS: Accent[] = [
  { id: 'lime', name: 'Лайм', color: '#d6ff43' },
  { id: 'lavender', name: 'Лаванда', color: '#c6baff' },
  { id: 'coral', name: 'Коралл', color: '#ff956b' },
  { id: 'ice', name: 'Лёд', color: '#9ddfff' },
  { id: 'silver', name: 'Серебро', color: '#d5d5de' },
];

export const WALLPAPERS: Wallpaper[] = [
  {
    id: 'carbon',
    name: 'Carbon Night',
    background:
      'radial-gradient(at 82% 60%, rgb(98, 104, 122), transparent 55%), linear-gradient(145deg, rgb(24, 25, 32), rgb(3, 4, 9))',
  },
  {
    id: 'acid',
    name: 'Acid Flow',
    background:
      'radial-gradient(at 18% 88%, rgb(193, 255, 65) 0%, rgb(85, 110, 22) 19%, transparent 48%), radial-gradient(at 96% 42%, rgb(146, 176, 49) 0%, rgb(48, 62, 21) 24%, transparent 52%), linear-gradient(147deg, rgb(10, 16, 11) 25%, rgb(38, 52, 19) 58%, rgb(16, 19, 8) 90%)',
  },
  {
    id: 'lavender',
    name: 'Lavender Flow',
    background:
      'radial-gradient(at 18% 12%, rgb(214, 200, 255), transparent 52%), radial-gradient(at 84% 68%, rgb(159, 128, 218), transparent 58%), linear-gradient(155deg, rgb(38, 30, 64), rgb(128, 106, 174) 55%, rgb(25, 20, 44))',
  },
  {
    id: 'solar',
    name: 'Solar Echo',
    background:
      'radial-gradient(at 26% 16%, rgb(255, 196, 141), transparent 54%), radial-gradient(at 80% 78%, rgb(215, 72, 34), transparent 62%), linear-gradient(160deg, rgb(46, 20, 15), rgb(150, 50, 20) 58%, rgb(27, 14, 12))',
  },
  {
    id: 'mint',
    name: 'Mint Haze',
    background:
      'radial-gradient(at 24% 18%, rgb(126, 207, 182), transparent 58%), linear-gradient(160deg, rgb(8, 30, 25), rgb(21, 58, 48) 52%, rgb(4, 15, 13))',
  },
  {
    id: 'noir',
    name: 'Noir Mono',
    background:
      'radial-gradient(at 72% 18%, rgb(74, 74, 74), transparent 60%), linear-gradient(150deg, rgb(25, 25, 25), rgb(4, 4, 4))',
  },
  {
    id: 'dune',
    name: 'Dune',
    background:
      'radial-gradient(at 70% 80%, rgb(196, 145, 94), transparent 55%), linear-gradient(160deg, rgb(44, 28, 18), rgb(122, 84, 53) 55%, rgb(29, 18, 12))',
  },
];

export function getAccent(id: string): Accent {
  return ACCENTS.find((accent) => accent.id === id) ?? ACCENTS[0];
}

export function getWallpaper(id: string): Wallpaper {
  return WALLPAPERS.find((wallpaper) => wallpaper.id === id) ?? WALLPAPERS[0];
}

export function makeScreen(wallpaperId = 'carbon', accentId = 'ice', widget: WidgetId = 'battery'): ScreenConfig {
  return {
    wallpaper: getWallpaper(wallpaperId),
    accent: getAccent(accentId),
    widget,
  };
}

export const DEFAULT_SCREEN: ScreenConfig = makeScreen('carbon', 'ice', 'battery');

export function createTheme(name: string, home = DEFAULT_SCREEN, lock = home): StudioTheme {
  return {
    name,
    home: structuredClone(home),
    lock: structuredClone(lock),
    createdAt: Date.now(),
  };
}

export function defaultTheme(): StudioTheme {
  return createTheme('Новая тема');
}

/** A theme's dominant colour, used for glows and placeholders. */
export function themeAccent(theme?: StudioTheme): string {
  return theme?.home.accent.color ?? '#c1ff41';
}

export function readableOn(hex: string): string {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? [...value].map((char) => char + char).join('') : value;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#14160a' : '#ffffff';
}

export function wallpaperStyle(wallpaper: Wallpaper): CSSProperties {
  const style: CSSProperties = { background: wallpaper.background };
  if (wallpaper.image) {
    style.backgroundImage = `linear-gradient(180deg, rgba(8, 9, 7, 0.16), rgba(8, 9, 7, 0.34)), url(${wallpaper.image})`;
    style.backgroundSize = 'cover';
    style.backgroundPosition = 'center';
  }
  return style;
}
