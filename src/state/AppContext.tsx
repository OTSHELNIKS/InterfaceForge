import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AppData, Post, PublishInput, SavedTheme, ScreenConfig, StudioTheme, User } from '../types';
import { createInitialData } from '../data/seed';
import { loadAppData, saveAppData } from '../lib/storage';
import { DEFAULT_SCREEN, defaultTheme } from '../lib/studio';
import { uid } from '../lib/format';

export type ToastTone = 'default' | 'success' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

export type StudioScreen = 'home' | 'lock';

interface StudioState {
  theme: StudioTheme;
  screen: StudioScreen;
}

interface AppContextValue {
  data: AppData;
  me: User;
  loading: boolean;
  studio: StudioState;
  setStudioScreen: (screen: StudioScreen) => void;
  updateStudioScreen: (patch: Partial<ScreenConfig>) => void;
  setStudioName: (name: string) => void;
  copyScreenToBoth: () => void;
  resetStudioScreen: () => void;
  openThemeInStudio: (theme: StudioTheme) => void;
  saveTheme: (theme: StudioTheme) => SavedTheme;
  removeTheme: (id: string) => void;
  userById: (id: string) => User | undefined;
  userByHandle: (handle: string) => User | undefined;
  isLiked: (postId: string) => boolean;
  isSaved: (postId: string) => boolean;
  isFollowing: (userId: string) => boolean;
  toggleLike: (postId: string) => void;
  toggleSave: (postId: string) => void;
  toggleFollow: (userId: string) => void;
  publish: (input: PublishInput) => Post;
  deletePost: (postId: string) => void;
  updateMe: (patch: Partial<Pick<User, 'name' | 'handle' | 'bio' | 'location' | 'avatar'>>) => void;
  postById: (id: string) => Post | undefined;
  toasts: ToastItem[];
  toast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function mergeData(stored: AppData, seed: AppData): AppData {
  const userIds = new Set(stored.users.map((user) => user.id));
  const postIds = new Set(stored.posts.map((post) => post.id));
  const users = [...stored.users, ...seed.users.filter((user) => !userIds.has(user.id))];
  const posts = [...stored.posts, ...seed.posts.filter((post) => !postIds.has(post.id))];
  return {
    ...stored,
    users,
    posts,
    likes: stored.likes ?? [],
    saves: stored.saves ?? [],
    follows: stored.follows ?? [],
    themes: stored.themes ?? [],
    seedVersion: seed.seedVersion,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [studio, setStudio] = useState<StudioState>(() => ({ theme: defaultTheme(), screen: 'home' }));
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const hydrated = useRef(false);
  const timers = useRef(new Map<string, number>());

  useEffect(() => {
    let cancelled = false;
    loadAppData()
      .then((stored) => {
        const seed = createInitialData();
        const next = stored ? mergeData(stored, seed) : seed;
        if (!cancelled) {
          hydrated.current = true;
          setData(next);
        }
      })
      .catch(() => {
        if (!cancelled) {
          hydrated.current = true;
          setData(createInitialData());
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!data || !hydrated.current) return;
    const handle = window.setTimeout(() => {
      saveAppData(data).catch((error: unknown) => {
        console.error('MODLAB: could not persist state', error);
      });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [data]);

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback((message: string, tone: ToastTone = 'default') => {
    const id = uid('toast');
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    const timer = window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
      timers.current.delete(id);
    }, 3200);
    timers.current.set(id, timer);
  }, []);

  const update = useCallback((updater: (current: AppData) => AppData) => {
    setData((current) => (current ? updater(current) : current));
  }, []);

  const me = useMemo(() => {
    if (!data) return createInitialData().users[0];
    return data.users.find((user) => user.id === 'me') ?? data.users[0];
  }, [data]);

  const userById = useCallback(
    (id: string) => data?.users.find((user) => user.id === id),
    [data],
  );

  const userByHandle = useCallback(
    (handle: string) =>
      data?.users.find((user) => user.handle.toLowerCase() === handle.replace(/^@/, '').toLowerCase()),
    [data],
  );

  const postById = useCallback((id: string) => data?.posts.find((post) => post.id === id), [data]);

  const isLiked = useCallback((postId: string) => data?.likes.includes(postId) ?? false, [data]);
  const isSaved = useCallback((postId: string) => data?.saves.includes(postId) ?? false, [data]);
  const isFollowing = useCallback((userId: string) => data?.follows.includes(userId) ?? false, [data]);

  const toggleLike = useCallback(
    (postId: string) => {
      if (!data) return;
      const liked = data.likes.includes(postId);
      update((current) => ({
        ...current,
        likes: liked ? current.likes.filter((id) => id !== postId) : [...current.likes, postId],
        posts: current.posts.map((post) =>
          post.id === postId
            ? { ...post, likes: Math.max(0, post.likes + (liked ? -1 : 1)) }
            : post,
        ),
      }));
    },
    [data, update],
  );

  const toggleSave = useCallback(
    (postId: string) => {
      if (!data) return;
      const saved = data.saves.includes(postId);
      update((current) => ({
        ...current,
        saves: saved ? current.saves.filter((id) => id !== postId) : [...current.saves, postId],
        posts: current.posts.map((post) =>
          post.id === postId
            ? { ...post, saves: Math.max(0, post.saves + (saved ? -1 : 1)) }
            : post,
        ),
      }));
      toast(saved ? 'Удалено из коллекции' : 'Сохранено в коллекцию', saved ? 'default' : 'success');
    },
    [data, toast, update],
  );

  const toggleFollow = useCallback(
    (userId: string) => {
      if (!data || userId === 'me') return;
      const following = data.follows.includes(userId);
      update((current) => ({
        ...current,
        follows: following
          ? current.follows.filter((id) => id !== userId)
          : [...current.follows, userId],
        users: current.users.map((user) =>
          user.id === userId
            ? { ...user, followers: Math.max(0, user.followers + (following ? -1 : 1)) }
            : user,
        ),
      }));
      const author = data.users.find((user) => user.id === userId);
      toast(
        following ? `Вы отписались от ${author?.name ?? 'автора'}` : `Вы подписались на ${author?.name ?? 'автора'}`,
        following ? 'default' : 'success',
      );
    },
    [data, toast, update],
  );

  const publish = useCallback(
    (input: PublishInput): Post => {
      const post: Post = {
        id: uid('p'),
        authorId: 'me',
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category,
        tags: input.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean).slice(0, 8),
        image: input.image,
        theme: input.theme ? structuredClone(input.theme) : undefined,
        wallpaper: input.wallpaper ? structuredClone(input.wallpaper) : undefined,
        likes: 0,
        saves: 0,
        createdAt: Date.now(),
        ratio: input.ratio ?? (input.category === 'themes' ? 1.2 : 1.1),
      };
      update((current) => ({ ...current, posts: [post, ...current.posts] }));
      toast('Работа опубликована — она уже в ленте', 'success');
      return post;
    },
    [toast, update],
  );

  const deletePost = useCallback(
    (postId: string) => {
      update((current) => ({
        ...current,
        posts: current.posts.filter((post) => post.id !== postId),
        likes: current.likes.filter((id) => id !== postId),
        saves: current.saves.filter((id) => id !== postId),
      }));
      toast('Работа удалена', 'default');
    },
    [toast, update],
  );

  const updateMe = useCallback(
    (patch: Partial<Pick<User, 'name' | 'handle' | 'bio' | 'location' | 'avatar'>>) => {
      update((current) => ({
        ...current,
        users: current.users.map((user) => (user.id === 'me' ? { ...user, ...patch } : user)),
      }));
    },
    [update],
  );

  const saveTheme = useCallback(
    (theme: StudioTheme): SavedTheme => {
      const item: SavedTheme = {
        id: uid('theme'),
        theme: structuredClone(theme),
        savedAt: Date.now(),
      };
      update((current) => ({ ...current, themes: [item, ...current.themes] }));
      toast('Тема сохранена в коллекции', 'success');
      return item;
    },
    [toast, update],
  );

  const removeTheme = useCallback(
    (id: string) => {
      update((current) => ({ ...current, themes: current.themes.filter((theme) => theme.id !== id) }));
      toast('Черновик удалён', 'default');
    },
    [toast, update],
  );

  const setStudioScreen = useCallback((screen: StudioScreen) => {
    setStudio((current) => ({ ...current, screen }));
  }, []);

  const updateStudioScreen = useCallback((patch: Partial<ScreenConfig>) => {
    setStudio((current) => {
      const key = current.screen;
      return {
        ...current,
        theme: {
          ...current.theme,
          [key]: { ...current.theme[key], ...patch },
        },
      };
    });
  }, []);

  const setStudioName = useCallback((name: string) => {
    setStudio((current) => ({ ...current, theme: { ...current.theme, name } }));
  }, []);

  const copyScreenToBoth = useCallback(() => {
    setStudio((current) => {
      const source = current.theme[current.screen];
      return {
        ...current,
        theme: {
          ...current.theme,
          home: structuredClone(source),
          lock: structuredClone(source),
        },
      };
    });
    toast('Настройки скопированы на второй экран', 'success');
  }, [toast]);

  const resetStudioScreen = useCallback(() => {
    setStudio((current) => ({
      ...current,
      theme: {
        ...current.theme,
        [current.screen]: structuredClone(DEFAULT_SCREEN),
      },
    }));
    toast('Экран сброшен', 'default');
  }, [toast]);

  const openThemeInStudio = useCallback(
    (theme: StudioTheme) => {
      setStudio({ theme: structuredClone(theme), screen: 'home' });
      toast(`Тема «${theme.name}» открыта в студии`, 'success');
    },
    [toast],
  );

  const value: AppContextValue = {
    data: data ?? createInitialData(),
    me,
    loading: !data,
    studio,
    setStudioScreen,
    updateStudioScreen,
    setStudioName,
    copyScreenToBoth,
    resetStudioScreen,
    openThemeInStudio,
    saveTheme,
    removeTheme,
    userById,
    userByHandle,
    isLiked,
    isSaved,
    isFollowing,
    toggleLike,
    toggleSave,
    toggleFollow,
    publish,
    deletePost,
    updateMe,
    postById,
    toasts,
    toast,
    dismissToast,
  };

  if (!data) {
    return (
      <div className="boot" role="status">
        <div className="boot__mark" aria-hidden="true">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z" />
            <path d="m3 7 9 5 9-5M12 12v10M7.5 4.5l9 5v5" />
          </svg>
        </div>
        <p>MOD<span>LAB</span></p>
        <small>Открываем мастерскую…</small>
      </div>
    );
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
