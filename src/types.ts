export type Category = 'themes' | 'wallpapers' | 'icons' | 'widgets' | 'aesthetic';

export type WidgetId = 'none' | 'clock' | 'calendar' | 'battery';

export interface Accent {
  id: string;
  name: string;
  color: string;
}

export interface Wallpaper {
  id: string;
  name: string;
  background: string;
  image?: string;
}

export interface ScreenConfig {
  wallpaper: Wallpaper;
  accent: Accent;
  widget: WidgetId;
}

export interface StudioTheme {
  name: string;
  home: ScreenConfig;
  lock: ScreenConfig;
  createdAt: number;
}

export interface User {
  id: string;
  name: string;
  handle: string;
  bio: string;
  avatar: string;
  location?: string;
  followers: number;
  verified?: boolean;
  joinedAt: number;
}

export interface Post {
  id: string;
  authorId: string;
  title: string;
  description: string;
  category: Category;
  tags: string[];
  image?: string;
  theme?: StudioTheme;
  wallpaper?: Wallpaper;
  likes: number;
  saves: number;
  createdAt: number;
  /** Media height divided by width. Used to build the masonry rhythm. */
  ratio: number;
}

export interface SavedTheme {
  id: string;
  theme: StudioTheme;
  savedAt: number;
}

export interface AppData {
  seedVersion: number;
  users: User[];
  posts: Post[];
  likes: string[];
  saves: string[];
  follows: string[];
  themes: SavedTheme[];
}

export interface PublishInput {
  title: string;
  description: string;
  category: Category;
  tags: string[];
  image?: string;
  theme?: StudioTheme;
  wallpaper?: Wallpaper;
  ratio?: number;
}

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'themes', label: 'Темы' },
  { id: 'wallpapers', label: 'Обои' },
  { id: 'icons', label: 'Иконки' },
  { id: 'widgets', label: 'Виджеты' },
  { id: 'aesthetic', label: 'Эстетика' },
];

export const CATEGORY_LABELS: Record<Category, string> = {
  themes: 'Темы',
  wallpapers: 'Обои',
  icons: 'Иконки',
  widgets: 'Виджеты',
  aesthetic: 'Эстетика',
};

export const WIDGET_LABELS: Record<WidgetId, string> = {
  none: 'Нет',
  clock: 'Часы',
  calendar: 'Календарь',
  battery: 'Батарея',
};
