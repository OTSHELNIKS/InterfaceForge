import { Bookmark, BookmarkCheck, Heart } from 'lucide-react';
import type { Post, User } from '../types';
import { CATEGORY_LABELS } from '../types';
import { authorPath } from '../lib/router';
import { formatCount } from '../lib/format';
import { useApp } from '../state/AppContext';
import { PostArtwork } from './Artwork';
import { Avatar, Verified } from './ui';

export function PostCard({ post, author, onOpen }: { post: Post; author: User; onOpen: (id: string) => void }) {
  const { isLiked, isSaved, toggleLike, toggleSave } = useApp();
  const liked = isLiked(post.id);
  const saved = isSaved(post.id);

  return (
    <article className="post-card">
      <div className="post-card__media" style={{ aspectRatio: `1 / ${Math.min(1.55, Math.max(0.78, post.ratio))}` }}>
        <PostArtwork post={post} />
        <button className="post-card__open" aria-label={`Открыть работу «${post.title}»`} onClick={() => onOpen(post.id)} />
        <span className="post-card__badge">{CATEGORY_LABELS[post.category]}</span>
        <button
          type="button"
          className={`save-pill ${saved ? 'is-saved' : ''}`}
          aria-pressed={saved}
          aria-label={saved ? 'Убрать из коллекции' : 'Сохранить в коллекцию'}
          onClick={() => toggleSave(post.id)}
        >
          {saved ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
          <span>{saved ? 'В коллекции' : 'Сохранить'}</span>
        </button>
      </div>

      <div className="post-card__body">
        <h3>
          <a
            href={`#/p/${post.id}`}
            onClick={(event) => {
              event.preventDefault();
              onOpen(post.id);
            }}
          >
            {post.title}
          </a>
        </h3>
        <div className="post-card__meta">
          <a className="post-card__author" href={`#${authorPath(author.handle)}`}>
            <Avatar user={author} size={22} />
            <span>{author.name}</span>
            {author.verified && <Verified name={author.name} />}
          </a>
          <button
            type="button"
            className={`mini-like ${liked ? 'is-liked' : ''}`}
            aria-label={liked ? 'Убрать отметку «вдохновился»' : 'Вдохновился'}
            aria-pressed={liked}
            onClick={() => toggleLike(post.id)}
          >
            <Heart size={15} aria-hidden="true" fill={liked ? 'currentColor' : 'none'} />
            <span>{formatCount(post.likes)}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

export function Masonry({ posts, onOpen }: { posts: Post[]; onOpen: (id: string) => void }) {
  const { userById } = useApp();
  return (
    <div className="masonry">
      {posts.map((post) => {
        const author = userById(post.authorId);
        if (!author) return null;
        return <PostCard key={post.id} post={post} author={author} onOpen={onOpen} />;
      })}
    </div>
  );
}
