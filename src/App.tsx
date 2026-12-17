import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Compass, Sparkles } from 'lucide-react';
import type { StudioTheme } from './types';
import { authorPath, navigate, useRoute } from './lib/router';
import { useApp } from './state/AppContext';
import { Header, Logo } from './components/Header';
import { FeedPage, type CategoryFilter, type SortMode } from './pages/FeedPage';
import { StudioPage } from './pages/StudioPage';
import { SavedPage } from './pages/SavedPage';
import { ProfilePage } from './pages/ProfilePage';
import { AuthorsPage } from './pages/AuthorsPage';
import { PostModal } from './components/PostModal';
import { PublishDialog } from './components/PublishDialog';
import { ToastStack } from './components/ToastStack';

type PublishMode = 'theme' | 'image';

export default function App() {
  const route = useRoute();
  const { me, studio, postById } = useApp();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [sort, setSort] = useState<SortMode>('trending');
  const [publish, setPublish] = useState<{ open: boolean; theme: StudioTheme; mode: PublishMode }>({
    open: false,
    theme: studio.theme,
    mode: 'image',
  });
  const scrollPos = useRef(0);
  const prevRoute = useRef('');

  const routeKey =
    route.name === 'author'
      ? `author:${route.handle}`
      : route.name === 'post'
        ? `post:${route.id}`
        : route.name;

  useEffect(() => {
    if (route.name !== 'post' && !prevRoute.current.startsWith('post:')) {
      window.scrollTo(0, 0);
    }
    prevRoute.current = routeKey;
  }, [route.name, routeKey]);

  const openPost = (id: string) => {
    scrollPos.current = window.scrollY;
    navigate(`/p/${id}`);
  };

  const closePost = () => {
    navigate('/');
    window.setTimeout(() => window.scrollTo(0, scrollPos.current), 80);
  };

  const updateSearch = (value: string) => {
    setSearch(value);
    if (route.name !== 'feed' && route.name !== 'post') navigate('/');
  };

  const openPublish = (theme: StudioTheme, mode: PublishMode) => {
    setPublish({ open: true, theme, mode });
  };

  const handleTag = (tag: string) => {
    setSearch(tag);
    setCategory('all');
    setSort('trending');
    navigate('/');
  };

  const currentPost = route.name === 'post' ? postById(route.id) : undefined;

  let content: React.ReactNode;
  if (route.name === 'studio') {
    content = <StudioPage onPublish={(theme) => openPublish(theme, 'theme')} />;
  } else if (route.name === 'saved') {
    content = <SavedPage onOpen={openPost} />;
  } else if (route.name === 'authors') {
    content = <AuthorsPage onOpenPost={openPost} />;
  } else if (route.name === 'author') {
    content = (
      <ProfilePage
        handle={route.handle}
        onOpenPost={openPost}
        onPublishTheme={(theme) => openPublish(theme, 'theme')}
        onPublishNew={() => openPublish(studio.theme, 'image')}
      />
    );
  } else if (route.name === 'post' && currentPost) {
    content = (
      <>
        <FeedPage
          query={search}
          category={category}
          sort={sort}
          onCategory={setCategory}
          onSort={setSort}
          onSearch={setSearch}
          onOpen={openPost}
        />
        <PostModal post={currentPost} onClose={closePost} onTag={handleTag} />
      </>
    );
  } else if (route.name === 'notfound' || (route.name === 'post' && !currentPost)) {
    content = (
      <div className="page">
        <div className="empty-state">
          <span className="empty-state__icon">
            <Compass size={26} aria-hidden="true" />
          </span>
          <h1>Такой страницы нет</h1>
          <p>Возможно, работа была удалена, а ссылка осталась.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
            <ArrowLeft size={17} aria-hidden="true" />
            Вернуться в ленту
          </button>
        </div>
      </div>
    );
  } else {
    content = (
      <FeedPage
        query={search}
        category={category}
        sort={sort}
        onCategory={setCategory}
        onSort={setSort}
        onSearch={setSearch}
        onOpen={openPost}
      />
    );
  }

  return (
    <div className="app">
      <Header route={route} search={search} onSearch={updateSearch} onCreate={() => openPublish(studio.theme, 'image')} />
      <main>{content}</main>

      <footer className="site-footer">
        <div className="site-footer__inner">
          <div>
            <Logo onClick={() => navigate('/')} />
            <p>Витрина интерфейсов и работ авторов. Сохраняйте, собирайте, публикуйте.</p>
          </div>
          <nav aria-label="Подвал">
            <a href="#/">Обзор</a>
            <a href="#/studio">Студия</a>
            <a href="#/saved">Коллекция</a>
            <a href={`#${authorPath(me.handle)}`}>Мой профиль</a>
          </nav>
          <p className="site-footer__note">
            <Sparkles size={14} aria-hidden="true" />
            Демо-версия: данные и публикации хранятся в вашем браузере.
          </p>
        </div>
      </footer>

      <PublishDialog
        open={publish.open}
        theme={publish.theme}
        defaultMode={publish.mode}
        onClose={() => setPublish((current) => ({ ...current, open: false }))}
        onPublished={() => {
          setPublish((current) => ({ ...current, open: false }));
          navigate(authorPath(me.handle));
        }}
      />

      <ToastStack />
    </div>
  );
}
