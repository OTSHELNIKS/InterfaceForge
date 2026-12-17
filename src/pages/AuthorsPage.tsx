import { ArrowUpRight, Check, MapPin, Plus, Users } from 'lucide-react';
import type { Post, User } from '../types';
import { authorPath, navigate } from '../lib/router';
import { formatCount, plural } from '../lib/format';
import { wallpaperStyle } from '../lib/studio';
import { useApp } from '../state/AppContext';
import { Avatar, Verified } from '../components/ui';

function thumbStyle(post: Post) {
  if (post.image) {
    return {
      backgroundImage: `linear-gradient(180deg, rgba(8, 9, 7, 0.06), rgba(8, 9, 7, 0.28)), url(${post.image})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  if (post.wallpaper) return wallpaperStyle(post.wallpaper);
  if (post.theme) return wallpaperStyle(post.theme.home.wallpaper);
  return { background: 'linear-gradient(150deg, #2a2f23, #12140f)' };
}

function AuthorProfileCard({ author, onOpenPost }: { author: User; onOpenPost: (id: string) => void }) {
  const { data, me, isFollowing, toggleFollow } = useApp();
  const works = data.posts
    .filter((post) => post.authorId === author.id)
    .sort((a, b) => b.createdAt - a.createdAt);
  const own = author.id === me.id;
  const following = isFollowing(author.id);

  return (
    <article className="author-profile-card">
      <div className="author-profile-card__top">
        <a className="author-profile-card__identity" href={`#${authorPath(author.handle)}`}>
          <Avatar user={author} size={58} />
          <span>
            <strong>
              {author.name}
              {author.verified && <Verified name={author.name} />}
            </strong>
            <small>@{author.handle}</small>
          </span>
        </a>
        {own ? (
          <span className="badge-you">Это вы</span>
        ) : (
          <button
            type="button"
            className={`follow-button ${following ? 'is-following' : ''}`}
            aria-pressed={following}
            onClick={() => toggleFollow(author.id)}
          >
            {following ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
            {following ? 'Вы подписаны' : 'Подписаться'}
          </button>
        )}
      </div>

      <p className="author-profile-card__bio">{author.bio}</p>

      <div className="author-profile-card__meta">
        {author.location && (
          <span>
            <MapPin size={13} aria-hidden="true" />
            {author.location}
          </span>
        )}
        <span>{formatCount(author.followers)} подписчиков</span>
        <span>
          {works.length} {plural(works.length, 'работа', 'работы', 'работ')}
        </span>
      </div>

      <div className="author-profile-card__works" aria-label={`Работы ${author.name}`}>
        {works.slice(0, 3).map((post) => (
          <button
            key={post.id}
            type="button"
            className="author-thumb"
            style={thumbStyle(post)}
            aria-label={`Открыть «${post.title}»`}
            title={post.title}
            onClick={() => onOpenPost(post.id)}
          />
        ))}
        {works.length === 0 && <span className="author-thumb author-thumb--empty">Пока нет работ</span>}
      </div>
    </article>
  );
}

export function AuthorsPage({ onOpenPost }: { onOpenPost: (id: string) => void }) {
  const { data, me } = useApp();
  const authors = [...data.users].sort((a, b) => b.followers - a.followers);

  return (
    <div className="page authors-page">
      <header className="feed-head">
        <div>
          <p className="eyebrow">
            <Users size={13} aria-hidden="true" />
            MODLAB / Авторы
          </p>
          <h1>Люди, которые собирают экраны</h1>
          <p className="page-subtitle">
            {authors.length} {plural(authors.length, 'автор', 'автора', 'авторов')} делятся темами, обоями и деталями
            интерфейсов. Подпишитесь, чтобы не пропускать новые работы.
          </p>
        </div>
        <button type="button" className="btn btn-outline feed-head__cta" onClick={() => navigate('/studio')}>
          Собрать свою тему
          <ArrowUpRight size={17} aria-hidden="true" />
        </button>
      </header>

      <div className="authors-grid">
        {authors.map((author) => (
          <AuthorProfileCard key={author.id} author={author} onOpenPost={onOpenPost} />
        ))}
      </div>

      <section className="authors-cta">
        <div>
          <p className="eyebrow">MODLAB / Сообщество</p>
          <h2>Станьте автором витрины</h2>
          <p>Соберите тему в студии или загрузите своё изображение — публикация займёт минуту.</p>
        </div>
        <button
          type="button"
          className="btn btn-dark"
          onClick={() => navigate(me.id ? authorPath(me.handle) : '/studio')}
        >
          Перейти в профиль
          <ArrowUpRight size={17} aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}
