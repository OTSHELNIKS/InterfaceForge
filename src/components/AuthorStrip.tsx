import { ArrowUpRight, Check, Plus } from 'lucide-react';
import type { Post, User } from '../types';
import { authorPath } from '../lib/router';
import { formatCount, plural } from '../lib/format';
import { useApp } from '../state/AppContext';
import { Avatar, Verified } from './ui';

export function AuthorStrip({ posts }: { posts: Post[] }) {
  const { data, me, isFollowing, toggleFollow } = useApp();
  const authors = data.users
    .filter((user) => user.id !== me.id)
    .sort((a, b) => b.followers - a.followers)
    .slice(0, 4);

  const countFor = (author: User) => posts.filter((post) => post.authorId === author.id).length;

  return (
    <section className="authors-strip" aria-labelledby="authors-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Авторы</p>
          <h2 id="authors-title">Кого стоит сохранить</h2>
        </div>
        <a className="section-heading__link" href="#/authors">
          Все авторы
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
      <div className="authors-row">
        {authors.map((author) => {
          const following = isFollowing(author.id);
          return (
            <article className="author-card" key={author.id}>
              <a className="author-card__main" href={`#${authorPath(author.handle)}`}>
                <Avatar user={author} size={48} />
                <span className="author-card__names">
                  <strong>
                    {author.name}
                    {author.verified && <Verified name={author.name} />}
                  </strong>
                  <span>@{author.handle}</span>
                </span>
              </a>
              <p className="author-card__bio">{author.bio}</p>
              <div className="author-card__foot">
                <span>
                  {formatCount(author.followers)} подписчиков · {countFor(author)}{' '}
                  {plural(countFor(author), 'работа', 'работы', 'работ')}
                </span>
                <button
                  type="button"
                  className={`follow-button ${following ? 'is-following' : ''}`}
                  aria-pressed={following}
                  onClick={() => toggleFollow(author.id)}
                >
                  {following ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                  {following ? 'Вы подписаны' : 'Подписаться'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
