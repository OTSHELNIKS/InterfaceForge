import { useEffect, useRef, useState, type DragEvent } from 'react';
import { ArrowUpRight, ImagePlus, Loader2, Sparkles, Upload, X } from 'lucide-react';
import type { Category, StudioTheme } from '../types';
import { CATEGORIES, WIDGET_LABELS } from '../types';
import { prepareImage } from '../lib/image';
import { useApp } from '../state/AppContext';
import { ThemeScene } from './Artwork';
import { CloseButton, Overlay } from './ui';

type Mode = 'theme' | 'image';

export function PublishDialog({
  open,
  onClose,
  theme,
  defaultMode,
  onPublished,
}: {
  open: boolean;
  onClose: () => void;
  theme?: StudioTheme | null;
  defaultMode?: Mode;
  onPublished?: () => void;
}) {
  const { publish } = useApp();
  const [mode, setMode] = useState<Mode>(theme ? 'theme' : 'image');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [category, setCategory] = useState<Category>('wallpapers');
  const [image, setImage] = useState<string | null>(null);
  const [ratio, setRatio] = useState(1.1);
  const [processing, setProcessing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const nextMode: Mode = defaultMode ?? (theme ? 'theme' : 'image');
    setMode(nextMode);
    setTitle(nextMode === 'theme' && theme ? theme.name : '');
    setDescription(
      nextMode === 'theme' && theme
        ? `Тема «${theme.name}»: обои ${theme.home.wallpaper.name}, акцент ${theme.home.accent.name.toLowerCase()}, виджет «${WIDGET_LABELS[theme.home.widget]}».`
        : '',
    );
    setTags(
      nextMode === 'theme' && theme
        ? `тема, ${theme.home.accent.name.toLowerCase()}, ${theme.home.wallpaper.name.toLowerCase()}`
        : '',
    );
    setCategory(nextMode === 'theme' ? 'themes' : 'wallpapers');
    setImage(null);
    setRatio(1.1);
    setError('');
    setProcessing(false);
    setDragging(false);
  }, [open, theme, defaultMode]);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setError('');
    setProcessing(true);
    try {
      const prepared = await prepareImage(file);
      setImage(prepared.dataUrl);
      setRatio(prepared.ratio);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось загрузить изображение.');
    } finally {
      setProcessing(false);
    }
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  };

  const submit = () => {
    setError('');
    if (title.trim().length < 2) {
      setError('Придумайте название — хотя бы два символа.');
      return;
    }
    if (mode === 'image' && !image) {
      setError('Загрузите изображение будущей работы.');
      return;
    }
    if (mode === 'theme' && !theme) {
      setError('Сначала соберите тему в студии.');
      return;
    }

    publish({
      title,
      description,
      category: mode === 'theme' ? 'themes' : category,
      tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      image: mode === 'image' ? image ?? undefined : undefined,
      theme: mode === 'theme' && theme ? theme : undefined,
      ratio: mode === 'image' ? ratio : undefined,
    });
    onPublished?.();
    onClose();
  };

  return (
    <Overlay open={open} onClose={onClose} labelledBy="publish-title" className="overlay--publish">
      <div className="publish">
        <div className="publish__head">
          <div>
            <p className="eyebrow">
              <Sparkles size={13} aria-hidden="true" />
              MODLAB / Публикация
            </p>
            <h2 id="publish-title">Поделиться работой</h2>
            <p>Ваша тема или изображение появятся в ленте и в профиле.</p>
          </div>
          <CloseButton onClick={onClose} />
        </div>

        <div className="publish__tabs" role="tablist" aria-label="Что публикуем">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'theme'}
            className={mode === 'theme' ? 'is-active' : ''}
            disabled={!theme}
            onClick={() => {
              setMode('theme');
              setCategory('themes');
              if (theme && !title.trim()) {
                setTitle(theme.name);
                setDescription(
                  `Тема «${theme.name}»: обои ${theme.home.wallpaper.name}, акцент ${theme.home.accent.name.toLowerCase()}, виджет «${WIDGET_LABELS[theme.home.widget]}».`,
                );
                setTags(`тема, ${theme.home.accent.name.toLowerCase()}, ${theme.home.wallpaper.name.toLowerCase()}`);
              }
            }}
          >
            <Sparkles size={16} aria-hidden="true" />
            Тема из студии
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'image'}
            className={mode === 'image' ? 'is-active' : ''}
            onClick={() => {
              setMode('image');
              setCategory('wallpapers');
            }}
          >
            <ImagePlus size={16} aria-hidden="true" />
            Своё изображение
          </button>
        </div>

        <div className="publish__grid">
          <div className="publish__preview">
            {mode === 'theme' && theme ? (
              <div className="publish__theme-preview">
                <ThemeScene theme={theme} variant="card" />
              </div>
            ) : image ? (
              <div className="publish__image-preview">
                <img src={image} alt="Предпросмотр будущей публикации" />
                <button type="button" className="publish__remove" aria-label="Убрать изображение" onClick={() => setImage(null)}>
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <label
                className={`upload-zone ${dragging ? 'is-dragging' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="visually-hidden"
                  onChange={(event) => void handleFile(event.target.files?.[0])}
                />
                {processing ? (
                  <>
                    <Loader2 className="spin" size={26} aria-hidden="true" />
                    <strong>Готовим изображение…</strong>
                    <span>Сжимаем до 1400 px</span>
                  </>
                ) : (
                  <>
                    <span className="upload-zone__icon">
                      <Upload size={22} aria-hidden="true" />
                    </span>
                    <strong>Загрузите изображение</strong>
                    <span>JPG, PNG или WebP · до 18 МБ</span>
                    <span className="upload-zone__action">Выбрать файл</span>
                  </>
                )}
              </label>
            )}

            {mode === 'image' && image && (
              <label className="publish__replace">
                <input
                  type="file"
                  accept="image/*"
                  className="visually-hidden"
                  onChange={(event) => void handleFile(event.target.files?.[0])}
                />
                Заменить изображение
              </label>
            )}

            <p className="publish__note">Публикуйте только свои работы или изображения, на которые у вас есть права.</p>
          </div>

          <div className="publish__fields">
            <label className="field">
              <span>Название</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value.slice(0, 60))}
                placeholder="Например, Aurora Glass"
                maxLength={60}
                data-autofocus
              />
            </label>

            <label className="field">
              <span>Описание</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value.slice(0, 300))}
                placeholder="Расскажите, что вдохновило и как собрана работа…"
                rows={3}
                maxLength={300}
              />
            </label>

            <label className="field">
              <span>Теги <em>через запятую</em></span>
              <input
                value={tags}
                onChange={(event) => setTags(event.target.value.slice(0, 120))}
                placeholder="обои, неон, тёмное"
                maxLength={120}
              />
            </label>

            <label className="field">
              <span>Категория</span>
              <select
                value={mode === 'theme' ? 'themes' : category}
                onChange={(event) => setCategory(event.target.value as Category)}
                disabled={mode === 'theme'}
              >
                {CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="publish__actions">
              <button type="button" className="btn btn-primary" onClick={submit} disabled={processing}>
                <ArrowUpRight size={18} aria-hidden="true" />
                Опубликовать
              </button>
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Отмена
              </button>
            </div>
          </div>
        </div>
      </div>
    </Overlay>
  );
}
