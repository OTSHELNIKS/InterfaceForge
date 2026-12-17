import { useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  Check,
  Download,
  Heart,
  Link2,
  Palette,
  Smartphone,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { Post } from '../types';
import { CATEGORY_LABELS, WIDGET_LABELS } from '../types';
import { authorPath, navigate } from '../lib/router';
import { formatCount, slugify, timeAgo } from '../lib/format';
import { downloadJson, copyText } from '../lib/image';
import { useApp } from '../state/AppContext';
import { PostArtwork } from './Artwork';
import { Avatar, CloseButton, Overlay, Verified } from './ui';

export function PostModal({
  post,
  onClose,
  onTag,
}: {
  post: Post;
  onClose: () => void;
  onTag: (tag: string) => void;
}) {
  const { userById, isLiked, isSaved, isFollowing, toggleLike, toggleSave, toggleFollow, openThemeInStudio, deletePost, toast } =
    useApp();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const author = userById(post.authorId);
  const liked = isLiked(post.id);
  const saved = isSaved(post.id);
  const own = post.authorId === 'me';
  const following = author ? isFollowing(author.id) : false;

  if (!author) return null;

  const handleCopyLink = async () => {
    const link = `${window.location.origin}${window.location.pathname}#/p/${post.id}`;
    const copied = await copyText(link);
    toast(copied ? 'Ссылка на работу скопирована' : 'Не удалось скопировать ссылку', copied ? 'success' : 'error');
  };

  const handleDownload = () => {
    if (!post.theme) return;
    downloadJson({ format: 'modlab-theme', version: 1, ...post.theme }, `${slugify(post.theme.name) || 'modlab-theme'}.json`);
    toast('Тема скачана в JSON', 'success');
  };

  const handleOpenStudio = () => {
    if (!post.theme) return;
    openThemeInStudio(post.theme);
    navigate('/studio');
  };

  return (
    <Overlay open onClose={onClose} labelledBy="post-title" className="overlay--post">
      <div className="post-modal">
        <CloseButton onClick={onClose} />

        <div className="post-modal__media">
          <PostArtwork post={post} variant="modal" />
        </div>

        <div className="post-modal__info">
          <div className="post-modal__meta">
            <span className="category-pill">{CATEGORY_LABELS[post.category]}</span>
            <time dateTime={new Date(post.createdAt).toISOString()}>{timeAgo(post.createdAt)}</time>
          </div>

          <h2 id="post-title">{post.title}</h2>
          {post.description && <p className="post-modal__description">{post.description}</p>}

          {post.tags.length > 0 && (
            <div className="tag-row">
              {post.tags.map((tag) => (
                <button key={tag} type="button" className="tag" onClick={() => onTag(tag)}>
                  #{tag}
                </button>
              ))}
            </div>
          )}

          {post.theme && (
            <dl className="theme-facts">
              <div>
                <dt>
                  <Palette size={14} aria-hidden="true" /> Обои
                </dt>
                <dd>{post.theme.home.wallpaper.name}</dd>
              </div>
              <div>
                <dt>
                  <Check size={14} aria-hidden="true" /> Акцент
                </dt>
                <dd>
                  <span className="theme-facts__dot" style={{ background: post.theme.home.accent.color }} />
                  {post.theme.home.accent.name}
                </dd>
              </div>
              <div>
                <dt>
                  <Smartphone size={14} aria-hidden="true" /> Виджет
                </dt>
                <dd>{WIDGET_LABELS[post.theme.home.widget]}</dd>
              </div>
            </dl>
          )}

          <div className="post-author">
            <a className="post-author__main" href={`#${authorPath(author.handle)}`}>
              <Avatar user={author} size={44} />
              <span>
                <strong>
                  {author.name}
                  {author.verified && <Verified name={author.name} />}
                </strong>
                <small>@{author.handle} · {formatCount(author.followers)} подписчиков</small>
              </span>
            </a>
            {!own && (
              <button
                type="button"
                className={`follow-button ${following ? 'is-following' : ''}`}
                aria-pressed={following}
                onClick={() => toggleFollow(author.id)}
              >
                {following ? 'Вы подписаны' : 'Подписаться'}
              </button>
            )}
          </div>

          <div className="post-stats">
            <span>
              <Bookmark size={15} aria-hidden="true" /> {formatCount(post.saves)} сохранений
            </span>
            <span>
              <Heart size={15} aria-hidden="true" /> {formatCount(post.likes)} вдохновений
            </span>
            <span>
              <CalendarDays size={15} aria-hidden="true" />{' '}
              {new Date(post.createdAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          </div>

          <div className="post-actions">
            <button type="button" className={`btn btn-primary ${saved ? 'is-saved' : ''}`} onClick={() => toggleSave(post.id)}>
              {saved ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />}
              {saved ? 'В коллекции' : 'Сохранить'}
            </button>
            <button
              type="button"
              className={`btn btn-icon ${liked ? 'is-liked' : ''}`}
              aria-label={liked ? 'Убрать вдохновение' : 'Вдохновился'}
              aria-pressed={liked}
              onClick={() => toggleLike(post.id)}
            >
              <Heart size={19} aria-hidden="true" fill={liked ? 'currentColor' : 'none'} />
            </button>
            {post.theme && (
              <button type="button" className="btn btn-soft" onClick={handleOpenStudio}>
                <Wand2 size={17} aria-hidden="true" />
                В студии
              </button>
            )}
          </div>

          <div className="post-links">
            <button type="button" onClick={handleCopyLink}>
              <Link2 size={15} aria-hidden="true" /> Скопировать ссылку
            </button>
            {post.theme && (
              <button type="button" onClick={handleDownload}>
                <Download size={15} aria-hidden="true" /> Скачать тему
              </button>
            )}
            {own &&
              (confirmDelete ? (
                <button
                  type="button"
                  className="is-danger"
                  onClick={() => {
                    deletePost(post.id);
                    onClose();
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" /> Точно удалить?
                </button>
              ) : (
                <button type="button" className="is-danger" onClick={() => setConfirmDelete(true)}>
                  <Trash2 size={15} aria-hidden="true" /> Удалить
                </button>
              ))}
          </div>
        </div>
      </div>
    </Overlay>
  );
}
