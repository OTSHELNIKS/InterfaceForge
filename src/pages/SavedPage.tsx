import { Bookmark, Compass } from 'lucide-react';
import { navigate } from '../lib/router';
import { plural } from '../lib/format';
import { useApp } from '../state/AppContext';
import { Masonry } from '../components/PostCard';

export function SavedPage({ onOpen }: { onOpen: (id: string) => void }) {
  const { data } = useApp();
  const saved = [...data.saves]
    .reverse()
    .map((id) => data.posts.find((post) => post.id === id))
    .filter((post): post is NonNullable<typeof post> => Boolean(post));

  return (
    <div className="page saved-page">
      <header className="feed-head">
        <div>
          <p className="eyebrow">
            <Bookmark size={13} aria-hidden="true" />
            MODLAB / Коллекция
          </p>
          <h1>Ваша коллекция</h1>
          <p className="page-subtitle">
            {saved.length > 0
              ? `${saved.length} ${plural(saved.length, 'работа', 'работы', 'работ')}, к которым хочется вернуться.`
              : 'Здесь хранятся работы, которые вы сохранили. Начните с ленты — там уже есть что забрать.'}
          </p>
        </div>
        <button type="button" className="btn btn-outline feed-head__cta" onClick={() => navigate('/')}>
          <Compass size={17} aria-hidden="true" />
          Смотреть ленту
        </button>
      </header>

      {saved.length > 0 ? (
        <Masonry posts={saved} onOpen={onOpen} />
      ) : (
        <div className="empty-state">
          <span className="empty-state__icon">
            <Bookmark size={26} aria-hidden="true" />
          </span>
          <h2>Пока пусто</h2>
          <p>Сохраняйте темы, обоины и находки — они будут ждать вас здесь.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
            В ленту
          </button>
        </div>
      )}
    </div>
  );
}
