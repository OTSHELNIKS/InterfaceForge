import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  Check,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { StudioTheme, User } from '../types';
import { authorPath, navigate } from '../lib/router';
import { formatCount, formatDate, normalizeHandle, plural, shortDate } from '../lib/format';
import { useApp } from '../state/AppContext';
import { Masonry } from '../components/PostCard';
import { ThemeScene } from '../components/Artwork';
import { Avatar, CloseButton, Overlay, Verified } from '../components/ui';

type Tab = 'works' | 'saved' | 'drafts';

export function ProfilePage({
  handle,
  onOpenPost,
  onPublishTheme,
  onPublishNew,
}: {
  handle: string;
  onOpenPost: (id: string) => void;
  onPublishTheme: (theme: StudioTheme) => void;
  onPublishNew: () => void;
}) {
  const { data, userByHandle, me, isFollowing, toggleFollow, openThemeInStudio, removeTheme, toast } = useApp();
  const [tab, setTab] = useState<Tab>('works');
  const [editOpen, setEditOpen] = useState(false);
  const user = userByHandle(handle);
  const isMe = user?.id === me.id;

  useEffect(() => {
    setTab('works');
  }, [handle]);

  if (!user) {
    return (
      <div className="page">
        <div className="empty-state">
          <span className="empty-state__icon">
            <UserPlus size={26} aria-hidden="true" />
          </span>
          <h1>Автор не найден</h1>
          <p>Возможно, ссылка устарела или профиль был переименован.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
            Вернуться в ленту
          </button>
        </div>
      </div>
    );
  }

  const works = data.posts
    .filter((post) => post.authorId === user.id)
    .sort((a, b) => b.createdAt - a.createdAt);
  const saved = data.posts.filter((post) => data.saves.includes(post.id));
  const totalSaves = works.reduce((sum, post) => sum + post.saves, 0);
  const following = isFollowing(user.id);
  const draftCount = data.themes.length;

  return (
    <div className="page profile-page">
      <div className="profile-banner" style={{ background: user.avatar }}>
        <span aria-hidden="true">@{user.handle}</span>
      </div>

      <section className="profile-head">
        <div className="profile-avatar">
          <Avatar user={user} size={104} />
        </div>
        <div className="profile-info">
          <div className="profile-name">
            <h1>
              {user.name}
              {user.verified && <Verified name={user.name} />}
            </h1>
            <p>@{user.handle}</p>
          </div>
          <p className="profile-bio">{user.bio}</p>
          <div className="profile-meta">
            {user.location && (
              <span>
                <MapPin size={15} aria-hidden="true" /> {user.location}
              </span>
            )}
            <span>
              <CalendarDays size={15} aria-hidden="true" /> С нами с {formatDate(user.joinedAt)}
            </span>
          </div>
        </div>
        <div className="profile-actions">
          {isMe ? (
            <>
              <button type="button" className="btn btn-outline" onClick={() => setEditOpen(true)}>
                <Pencil size={16} aria-hidden="true" />
                Редактировать профиль
              </button>
              <button type="button" className="btn btn-primary" onClick={onPublishNew}>
                <Plus size={17} aria-hidden="true" />
                Новая работа
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`btn ${following ? 'btn-outline' : 'btn-primary'}`}
                aria-pressed={following}
                onClick={() => toggleFollow(user.id)}
              >
                {following ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                {following ? 'Вы подписаны' : 'Подписаться'}
              </button>
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(`${window.location.origin}${window.location.pathname}#${authorPath(user.handle)}`)
                    .then(() => toast('Ссылка на профиль скопирована', 'success'))
                    .catch(() => toast('Не удалось скопировать ссылку', 'error'));
                }}
              >
                Поделиться
              </button>
            </>
          )}
        </div>
      </section>

      <div className="profile-stats">
        <div>
          <strong>{works.length}</strong>
          <span>{plural(works.length, 'работа', 'работы', 'работ')}</span>
        </div>
        <div>
          <strong>{formatCount(totalSaves)}</strong>
          <span>сохранений</span>
        </div>
        <div>
          <strong>{formatCount(user.followers)}</strong>
          <span>{plural(user.followers, 'подписчик', 'подписчика', 'подписчиков')}</span>
        </div>
        {isMe && (
          <div>
            <strong>{formatCount(data.saves.length)}</strong>
            <span>в коллекции</span>
          </div>
        )}
      </div>

      <div className="profile-tabs" role="tablist" aria-label="Разделы профиля">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'works'}
          className={tab === 'works' ? 'is-active' : ''}
          onClick={() => setTab('works')}
        >
          Работы <span>{works.length}</span>
        </button>
        {isMe && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'saved'}
              className={tab === 'saved' ? 'is-active' : ''}
              onClick={() => setTab('saved')}
            >
              Сохранённое <span>{saved.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'drafts'}
              className={tab === 'drafts' ? 'is-active' : ''}
              onClick={() => setTab('drafts')}
            >
              Мои темы <span>{draftCount}</span>
            </button>
          </>
        )}
      </div>

      <div className="profile-content">
        {tab === 'works' &&
          (works.length > 0 ? (
            <Masonry posts={works} onOpen={onOpenPost} />
          ) : (
            <div className="empty-state">
              <span className="empty-state__icon">
                <Sparkles size={26} aria-hidden="true" />
              </span>
              <h2>{isMe ? 'Здесь появится ваша первая работа' : 'Пока нет опубликованных работ'}</h2>
              <p>
                {isMe
                  ? 'Соберите тему в студии или загрузите изображение — и поделитесь с сообществом.'
                  : 'Загляните в ленту: там уже есть что сохранить.'}
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => (isMe ? onPublishNew() : navigate('/'))}
              >
                {isMe ? 'Создать работу' : 'Смотреть ленту'}
              </button>
            </div>
          ))}

        {tab === 'saved' &&
          (saved.length > 0 ? (
            <Masonry posts={saved} onOpen={onOpenPost} />
          ) : (
            <div className="empty-state">
              <span className="empty-state__icon">
                <Bookmark size={26} aria-hidden="true" />
              </span>
              <h2>Коллекция пока пуста</h2>
              <p>Нажимайте «Сохранить» на работах, которые вдохновляют.</p>
              <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
                Найти вдохновение
              </button>
            </div>
          ))}

        {tab === 'drafts' &&
          (data.themes.length > 0 ? (
            <div className="draft-grid">
              {data.themes.map((item) => (
                <article className="draft-card" key={item.id}>
                  <button
                    type="button"
                    className="draft-card__preview"
                    onClick={() => {
                      openThemeInStudio(item.theme);
                      navigate('/studio');
                    }}
                    aria-label={`Открыть тему «${item.theme.name}» в студии`}
                  >
                    <ThemeScene theme={item.theme} />
                  </button>
                  <div className="draft-card__body">
                    <div>
                      <h3>{item.theme.name}</h3>
                      <p>
                        {shortDate(item.savedAt)} · {item.theme.home.wallpaper.name} · {item.theme.home.accent.name}
                      </p>
                    </div>
                    <div className="draft-card__actions">
                      <button type="button" className="mini-button" onClick={() => onPublishTheme(item.theme)}>
                        <ArrowUpRight size={14} aria-hidden="true" /> Опубликовать
                      </button>
                      <button
                        type="button"
                        className="icon-button icon-button--small icon-button--danger"
                        aria-label={`Удалить «${item.theme.name}»`}
                        onClick={() => removeTheme(item.id)}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-state__icon">
                <Sparkles size={26} aria-hidden="true" />
              </span>
              <h2>Сохранённых тем пока нет</h2>
              <p>Соберите тему в студии и нажмите «Сохранить тему» — она появится здесь.</p>
              <button type="button" className="btn btn-primary" onClick={() => navigate('/studio')}>
                Открыть студию
              </button>
            </div>
          ))}
      </div>

      <EditProfileDialog open={editOpen} onClose={() => setEditOpen(false)} />
    </div>
  );
}

const AVATAR_OPTIONS = [
  'linear-gradient(135deg, #d6ff43, #4f7a25)',
  'linear-gradient(135deg, #9ddfff, #4b6cff)',
  'linear-gradient(135deg, #c6baff, #7a5cff)',
  'linear-gradient(135deg, #ffb37d, #d2743e)',
  'linear-gradient(135deg, #ff5fd2, #6a2dff)',
  'linear-gradient(135deg, #d5d5de, #6c6f7a)',
];

function EditProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me, data, updateMe, toast } = useApp();
  const [name, setName] = useState(me.name);
  const [handle, setHandle] = useState(me.handle);
  const [bio, setBio] = useState(me.bio);
  const [location, setLocation] = useState(me.location ?? '');
  const [avatar, setAvatar] = useState(me.avatar);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(me.name);
    setHandle(me.handle);
    setBio(me.bio);
    setLocation(me.location ?? '');
    setAvatar(me.avatar);
    setError('');
  }, [open, me]);

  const save = () => {
    setError('');
    if (name.trim().length < 2) {
      setError('Имя должно быть хотя бы из двух символов.');
      return;
    }
    const nextHandle = normalizeHandle(handle);
    if (nextHandle.length < 2) {
      setError('Ник должен содержать хотя бы два символа: латиница, цифры, точка или дефис.');
      return;
    }
    const taken = data.users.some(
      (user: User) => user.id !== me.id && user.handle.toLowerCase() === nextHandle.toLowerCase(),
    );
    if (taken) {
      setError('Этот ник уже занят — попробуйте другой.');
      return;
    }
    updateMe({
      name: name.trim().slice(0, 40),
      handle: nextHandle,
      bio: bio.trim().slice(0, 240),
      location: location.trim().slice(0, 40),
      avatar,
    });
    toast('Профиль обновлён', 'success');
    onClose();
  };

  return (
    <Overlay open={open} onClose={onClose} labelledBy="edit-profile-title">
      <div className="dialog">
        <div className="dialog__head">
          <div>
            <p className="eyebrow">MODLAB / Профиль</p>
            <h2 id="edit-profile-title">Редактировать профиль</h2>
          </div>
          <CloseButton onClick={onClose} />
        </div>

        <div className="dialog__avatar">
          <Avatar user={{ name: name || me.name, avatar }} size={72} />
          <div className="avatar-options" role="group" aria-label="Цвет аватара">
            {AVATAR_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`avatar-option ${avatar === option ? 'is-active' : ''}`}
                style={{ background: option }}
                aria-label="Выбрать этот цвет аватара"
                aria-pressed={avatar === option}
                onClick={() => setAvatar(option)}
              />
            ))}
          </div>
        </div>

        <div className="dialog__grid">
          <label className="field">
            <span>Имя</span>
            <input value={name} onChange={(event) => setName(event.target.value.slice(0, 40))} maxLength={40} />
          </label>
          <label className="field">
            <span>Ник</span>
            <div className="input-prefix">
              <span>@</span>
              <input
                value={handle}
                onChange={(event) => setHandle(event.target.value.slice(0, 24))}
                maxLength={24}
                autoComplete="off"
              />
            </div>
          </label>
        </div>

        <label className="field">
          <span>О себе</span>
          <textarea value={bio} onChange={(event) => setBio(event.target.value.slice(0, 240))} rows={3} maxLength={240} />
        </label>

        <label className="field">
          <span>Город</span>
          <input value={location} onChange={(event) => setLocation(event.target.value.slice(0, 40))} maxLength={40} />
        </label>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog__actions">
          <button type="button" className="btn btn-primary" onClick={save}>
            Сохранить
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Отмена
          </button>
        </div>
      </div>
    </Overlay>
  );
}
