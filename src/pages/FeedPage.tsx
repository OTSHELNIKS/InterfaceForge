import { useMemo } from 'react';
import { ArrowUpRight, SearchX, Sparkles } from 'lucide-react';
import type { Category } from '../types';
import { CATEGORIES, CATEGORY_LABELS } from '../types';
import { navigate } from '../lib/router';
import { plural } from '../lib/format';
import { useApp } from '../state/AppContext';
import { Masonry } from '../components/PostCard';
import { AuthorStrip } from '../components/AuthorStrip';

export type SortMode = 'trending' | 'new';
export type CategoryFilter = Category | 'all';

export function FeedPage({
  query,
  category,
  sort,
  onCategory,
  onSort,
  onSearch,
  onOpen,
}: {
  query: string;
  category: CategoryFilter;
  sort: SortMode;
  onCategory: (category: CategoryFilter) => void;
  onSort: (sort: SortMode) => void;
  onSearch: (value: string) => void;
  onOpen: (id: string) => void;
}) {
  const { data, userById } = useApp();
  const needle = query.trim().toLowerCase();

  const counts = useMemo(() => {
    const base: Record<string, number> = { all: data.posts.length };
    for (const item of CATEGORIES) {
      base[item.id] = data.posts.filter((post) => post.category === item.id).length;
    }
    return base;
  }, [data.posts]);

  const posts = useMemo(() => {
    const filtered = data.posts.filter((post) => {
      if (category !== 'all' && post.category !== category) return false;
      if (!needle) return true;
      const author = userById(post.authorId);
      const haystack = [post.title, post.description, ...post.tags, author?.name ?? '', author?.handle ?? ''];
      return haystack.some((value) => value.toLowerCase().includes(needle));
    });

    if (sort === 'new') return filtered.sort((a, b) => b.createdAt - a.createdAt);

    return filtered.sort((a, b) => {
      const score = (post: { likes: number; saves: number; createdAt: number }) => {
        const ageHours = Math.max(1, (Date.now() - post.createdAt) / 3_600_000);
        return (post.likes + post.saves * 1.6) / Math.pow(ageHours + 8, 0.32);
      };
      return score(b) - score(a);
    });
  }, [category, data.posts, needle, sort, userById]);

  const title = needle
    ? `Поиск: «${query.trim()}»`
    : category !== 'all'
      ? `${CATEGORY_LABELS[category]} сообщества`
      : 'Экраны, которые хочется сохранить';

  const subtitle = needle
    ? `${posts.length} ${plural(posts.length, 'работа', 'работы', 'работ')} по вашему запросу`
    : category !== 'all'
      ? `${posts.length} ${plural(posts.length, 'работа', 'работы', 'работ')} в этой категории — сохраняйте лучшее`
      : 'Темы, обоины и детали интерфейса от авторов сообщества. Сохраняйте в коллекцию и открывайте в студии.';

  return (
    <div className="page feed-page">
      <section className="feed-head">
        <div>
          <p className="eyebrow">
            <Sparkles size={13} aria-hidden="true" />
            MODLAB / Обзор
          </p>
          <h1>{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <button type="button" className="btn btn-outline feed-head__cta" onClick={() => navigate('/studio')}>
          Собрать свою тему
          <ArrowUpRight size={17} aria-hidden="true" />
        </button>
      </section>

      <div className="feed-toolbar">
        <div className="chip-row" role="group" aria-label="Категории работ">
          <button
            type="button"
            className={`chip ${category === 'all' ? 'is-active' : ''}`}
            aria-pressed={category === 'all'}
            onClick={() => onCategory('all')}
          >
            Все <span>{counts.all}</span>
          </button>
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`chip ${category === item.id ? 'is-active' : ''}`}
              aria-pressed={category === item.id}
              onClick={() => onCategory(item.id)}
            >
              {item.label} <span>{counts[item.id] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="sort-switch" role="group" aria-label="Сортировка">
          <button
            type="button"
            className={sort === 'trending' ? 'is-active' : ''}
            aria-pressed={sort === 'trending'}
            onClick={() => onSort('trending')}
          >
            В тренде
          </button>
          <button
            type="button"
            className={sort === 'new' ? 'is-active' : ''}
            aria-pressed={sort === 'new'}
            onClick={() => onSort('new')}
          >
            Новые
          </button>
        </div>
      </div>

      {!needle && category === 'all' && <AuthorStrip posts={data.posts} />}

      {posts.length > 0 ? (
        <Masonry posts={posts} onOpen={onOpen} />
      ) : (
        <div className="empty-state">
          <span className="empty-state__icon">
            <SearchX size={26} aria-hidden="true" />
          </span>
          <h2>Пока ничего не нашлось</h2>
          <p>Попробуйте другой запрос или загляните в соседнюю категорию.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onSearch('');
              onCategory('all');
            }}
          >
            Сбросить фильтры
          </button>
        </div>
      )}

      {!needle && category === 'all' && posts.length > 0 && (
        <section className="feed-cta">
          <div>
            <p className="eyebrow">MODLAB / Мастерская</p>
            <h2>Ваш экран — тоже работа</h2>
            <p>Соберите тему из готовых обоев и акцентов или загрузите своё изображение. Опубликуйте — и вас увидят авторы.</p>
          </div>
          <button type="button" className="btn btn-dark" onClick={() => navigate('/studio')}>
            Открыть студию
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
        </section>
      )}
    </div>
  );
}
