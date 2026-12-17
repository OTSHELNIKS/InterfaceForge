import { useRef } from 'react';
import {
  ArrowUpRight,
  Battery,
  Bookmark,
  CalendarDays,
  Check,
  Clock3,
  Copy,
  Lock,
  RotateCcw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { StudioTheme, WidgetId } from '../types';
import { WIDGET_LABELS } from '../types';
import { ACCENTS, WALLPAPERS, readableOn, wallpaperStyle } from '../lib/studio';
import { useApp } from '../state/AppContext';
import { PhonePreview } from '../components/PhonePreview';

const WIDGET_ICONS: Record<WidgetId, typeof Clock3 | null> = {
  none: null,
  clock: Clock3,
  calendar: CalendarDays,
  battery: Battery,
};

export function StudioPage({ onPublish }: { onPublish: (theme: StudioTheme) => void }) {
  const {
    data,
    studio,
    setStudioScreen,
    updateStudioScreen,
    setStudioName,
    copyScreenToBoth,
    resetStudioScreen,
    saveTheme,
    removeTheme,
    openThemeInStudio,
    toast,
  } = useApp();
  const nameRef = useRef<HTMLInputElement>(null);
  const config = studio.theme[studio.screen];
  const screenLabel = studio.screen === 'home' ? 'Домашний экран' : 'Экран блокировки';

  const trimmedName = studio.theme.name.trim();

  const handleSave = () => {
    if (trimmedName.length < 2) {
      toast('Дайте теме название — хотя бы два символа', 'error');
      nameRef.current?.focus();
      return;
    }
    saveTheme({ ...studio.theme, name: trimmedName, createdAt: Date.now() });
  };

  const handlePublish = () => {
    if (trimmedName.length < 2) {
      toast('Дайте теме название — хотя бы два символа', 'error');
      nameRef.current?.focus();
      return;
    }
    const theme = { ...studio.theme, name: trimmedName, createdAt: Date.now() };
    setStudioName(trimmedName);
    onPublish(theme);
  };

  return (
    <div className="page studio-page">
      <header className="studio-head">
        <p className="eyebrow">MODLAB / Студия</p>
        <h1>Собери свой экран</h1>
        <p className="page-subtitle">
          Настрой домашний экран и экран блокировки отдельно или используй одно оформление для обоих.
        </p>
      </header>

      <div className="studio-grid">
        <section className="studio-preview" aria-label="Предпросмотр темы">
          <div className="screen-switch" role="group" aria-label="Выбор редактируемого экрана">
            <button
              type="button"
              className={studio.screen === 'home' ? 'is-active' : ''}
              aria-pressed={studio.screen === 'home'}
              onClick={() => setStudioScreen('home')}
            >
              <Smartphone size={16} aria-hidden="true" />
              Домашний экран
            </button>
            <button
              type="button"
              className={studio.screen === 'lock' ? 'is-active' : ''}
              aria-pressed={studio.screen === 'lock'}
              onClick={() => setStudioScreen('lock')}
            >
              <Lock size={16} aria-hidden="true" />
              Экран блокировки
            </button>
          </div>

          <div className="studio-phones">
            <figure className={`studio-figure ${studio.screen === 'home' ? 'is-active' : ''}`}>
              <div className="studio-figure__screen">
                <PhonePreview config={studio.theme.home} screen="home" />
              </div>
              <figcaption>
                <span />
                Домашний экран
              </figcaption>
            </figure>
            <figure className={`studio-figure ${studio.screen === 'lock' ? 'is-active' : ''}`}>
              <div className="studio-figure__screen">
                <PhonePreview config={studio.theme.lock} screen="lock" />
              </div>
              <figcaption>
                <span />
                Экран блокировки
              </figcaption>
            </figure>
          </div>

          <p className="studio-note">Предпросмотр не меняет настройки телефона</p>
        </section>

        <section className="studio-form" aria-labelledby="studio-form-title">
          <div className="studio-form__head">
            <span className="studio-form__icon" aria-hidden="true">
              {studio.screen === 'home' ? <Smartphone size={20} /> : <Lock size={20} />}
            </span>
            <div>
              <p>Настройки экрана</p>
              <h2 id="studio-form-title">{screenLabel}</h2>
            </div>
          </div>

          <fieldset className="studio-fieldset">
            <legend>
              Обои · <span>{config.wallpaper.name}</span>
            </legend>
            <div className="wallpaper-grid">
              {WALLPAPERS.map((wallpaper) => {
                const active = config.wallpaper.id === wallpaper.id;
                return (
                  <button
                    key={wallpaper.id}
                    type="button"
                    className={`wallpaper-tile ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    aria-label={`Обои ${wallpaper.name}`}
                    style={wallpaperStyle(wallpaper)}
                    onClick={() => updateStudioScreen({ wallpaper })}
                  >
                    <span className="wallpaper-tile__shade" />
                    <span className="wallpaper-tile__name">{wallpaper.name}</span>
                    {active && (
                      <span className="wallpaper-tile__check">
                        <Check size={14} aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="studio-fieldset">
            <legend>
              Акцент · <span>{config.accent.name}</span>
            </legend>
            <div className="accent-row">
              {ACCENTS.map((accent) => {
                const active = config.accent.id === accent.id;
                return (
                  <button
                    key={accent.id}
                    type="button"
                    className={`accent-button ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    aria-label={accent.name}
                    title={accent.name}
                    onClick={() => updateStudioScreen({ accent })}
                  >
                    <span
                      className="accent-button__dot"
                      style={{ background: accent.color, color: readableOn(accent.color) }}
                    >
                      {active && <Check size={17} aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="studio-fieldset">
            <legend>Виджет</legend>
            <div className="widget-row">
              {(Object.keys(WIDGET_LABELS) as WidgetId[]).map((widget) => {
                const Icon = WIDGET_ICONS[widget];
                const active = config.widget === widget;
                return (
                  <button
                    key={widget}
                    type="button"
                    className={`widget-button ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => updateStudioScreen({ widget })}
                  >
                    {Icon && <Icon size={16} aria-hidden="true" />}
                    {WIDGET_LABELS[widget]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="studio-tools">
            <button type="button" className="text-button text-button--accent" onClick={copyScreenToBoth}>
              <Copy size={16} aria-hidden="true" />
              Скопировать на второй экран
            </button>
            <button type="button" className="text-button" onClick={resetStudioScreen}>
              <RotateCcw size={16} aria-hidden="true" />
              Сбросить экран
            </button>
          </div>

          <label className="field studio-name">
            <span>Название темы</span>
            <input
              ref={nameRef}
              value={studio.theme.name}
              onChange={(event) => setStudioName(event.target.value.slice(0, 48))}
              placeholder="Моя тема"
              maxLength={48}
              autoComplete="off"
            />
          </label>

          <div className="studio-actions">
            <button type="button" className="btn btn-primary" onClick={handleSave}>
              <Bookmark size={17} aria-hidden="true" />
              Сохранить тему
            </button>
            <button type="button" className="btn btn-outline" onClick={handlePublish}>
              <ArrowUpRight size={17} aria-hidden="true" />
              Опубликовать
            </button>
          </div>
          <p className="studio-hint">
            Тема сохранится в вашей коллекции. Опубликуйте — и она появится в ленте сообщества.
          </p>

          {data.themes.length > 0 && (
            <div className="studio-saved">
              <div className="studio-saved__head">
                <h2>Мои темы</h2>
                <span>{data.themes.length}</span>
              </div>
              <ul>
                {data.themes.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="studio-saved__main"
                      onClick={() => openThemeInStudio(item.theme)}
                      title="Открыть тему"
                    >
                      <span
                        className="studio-saved__swatch"
                        style={wallpaperStyle(item.theme.home.wallpaper)}
                        aria-hidden="true"
                      />
                      <span className="studio-saved__name">{item.theme.name}</span>
                      <span className="studio-saved__meta">
                        {item.theme.home.accent.name} · {WIDGET_LABELS[item.theme.home.widget]}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-button icon-button--small"
                      aria-label={`Опубликовать «${item.theme.name}»`}
                      title="Опубликовать"
                      onClick={() => onPublish(item.theme)}
                    >
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-button icon-button--small icon-button--danger"
                      aria-label={`Удалить «${item.theme.name}»`}
                      title="Удалить"
                      onClick={() => removeTheme(item.id)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
