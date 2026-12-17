import { Bookmark, Plus, Search } from 'lucide-react';
import type { Route } from '../lib/router';
import { authorPath, navigate } from '../lib/router';
import { useApp } from '../state/AppContext';
import { Avatar } from './ui';

const NAV = [
  { path: '/', label: 'Обзор', key: 'feed' },
  { path: '/studio', label: 'Студия', key: 'studio' },
  { path: '/saved', label: 'Коллекция', key: 'saved' },
  { path: '/authors', label: 'Авторы', key: 'authors' },
] as const;

export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <a
      href="#/"
      className="brand"
      aria-label="MODLAB — на главную"
      onClick={(event) => {
        if (onClick) {
          event.preventDefault();
          onClick();
        }
      }}
    >
      <span className="brand__mark" aria-hidden="true">
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z" />
          <path d="m3 7 9 5 9-5M12 12v10M7.5 4.5l9 5v5" />
        </svg>
      </span>
      <span className="brand__word">
        MOD<span>LAB</span>
      </span>
    </a>
  );
}

export function Header({
  route,
  search,
  onSearch,
  onCreate,
}: {
  route: Route;
  search: string;
  onSearch: (value: string) => void;
  onCreate: () => void;
}) {
  const { me, data } = useApp();
  const activeKey = route.name === 'post' ? 'feed' : route.name;
  const savedCount = data.saves.length;

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Logo onClick={() => navigate('/')} />

        <nav className="main-nav" aria-label="Основная навигация">
          {NAV.map((item) => (
            <a
              key={item.key}
              href={`#${item.path}`}
              className={activeKey === item.key ? 'is-active' : ''}
              aria-current={activeKey === item.key ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <label className="header-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Темы, обои, авторы…"
            aria-label="Поиск тем, обоев и авторов"
          />
          {search && (
            <button type="button" className="header-search__clear" aria-label="Очистить поиск" onClick={() => onSearch('')}>
              ×
            </button>
          )}
        </label>

        <div className="header-actions">
          <button
            type="button"
            className="icon-button header-saved"
            aria-label={`Коллекция, сохранено: ${savedCount}`}
            title="Коллекция"
            onClick={() => navigate('/saved')}
          >
            <Bookmark size={19} aria-hidden="true" />
            {savedCount > 0 && <span className="header-saved__count">{savedCount > 99 ? '99+' : savedCount}</span>}
          </button>

          <button type="button" className="btn btn-primary header-create" onClick={onCreate} aria-label="Создать работу" title="Создать работу">
            <Plus size={18} aria-hidden="true" />
            <span>Создать</span>
          </button>

          <button
            type="button"
            className="header-avatar"
            aria-label="Мой профиль"
            title="Мой профиль"
            onClick={() => navigate(authorPath(me.handle))}
          >
            <Avatar user={me} size={38} />
          </button>
        </div>
      </div>
    </header>
  );
}
