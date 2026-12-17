import { useEffect, useState, type CSSProperties } from 'react';
import { Battery, CalendarDays, Camera, Clock3, Flashlight, Image as ImageIcon, Music2, Smartphone } from 'lucide-react';
import type { ScreenConfig, WidgetId } from '../types';
import { readableOn, wallpaperStyle } from '../lib/studio';

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function dateLabel(date: Date): string {
  const value = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' }).format(date);
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function timeLabel(date: Date): string {
  return new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(date);
}

function Widget({ widget, accent }: { widget: WidgetId; accent: string }) {
  const now = useNow();
  if (widget === 'none') return null;

  if (widget === 'battery') {
    return (
      <div className="phone-widget">
        <div className="phone-widget__head" style={{ color: accent }}>
          <Battery aria-hidden="true" />
          <span>Батарея</span>
        </div>
        <div className="phone-widget__value">84%</div>
        <div className="phone-widget__bar">
          <span style={{ width: '84%', background: accent }} />
        </div>
      </div>
    );
  }

  if (widget === 'clock') {
    return (
      <div className="phone-widget">
        <div className="phone-widget__head" style={{ color: accent }}>
          <Clock3 aria-hidden="true" />
          <span>Часы</span>
          <span className="phone-widget__more">Сегодня</span>
        </div>
        <div className="phone-widget__clock">{timeLabel(now)}</div>
        <div className="phone-widget__sub">Фокус · до 18:00</div>
      </div>
    );
  }

  return (
    <div className="phone-widget">
      <div className="phone-widget__head" style={{ color: accent }}>
        <CalendarDays aria-hidden="true" />
        <span>Календарь</span>
        <span className="phone-widget__more">{now.getDate()} дек</span>
      </div>
      <div className="phone-widget__event">
        <span className="phone-widget__dot" style={{ background: accent }} />
        <span>10:00</span>
        <b>Созвон с командой</b>
      </div>
      <div className="phone-widget__event">
        <span className="phone-widget__dot" style={{ background: 'rgba(255,255,255,.35)' }} />
        <span>18:30</span>
        <b>Прогулка</b>
      </div>
    </div>
  );
}

export function PhonePreview({
  config,
  screen,
  className = '',
}: {
  config: ScreenConfig;
  screen: 'home' | 'lock';
  className?: string;
}) {
  const now = useNow();
  const accent = config.accent.color;
  const style = {
    '--accent': accent,
    '--on-accent': readableOn(accent),
  } as CSSProperties;

  return (
    <div className={`phone phone--${screen} ${className}`} style={style} role="img" aria-label={`${screen === 'home' ? 'Домашний экран' : 'Экран блокировки'}: ${config.wallpaper.name}, акцент ${config.accent.name}`}>
      <div className="phone__wall" style={wallpaperStyle(config.wallpaper)} />
      <div className="phone__scrim" />
      <span className="phone__island" aria-hidden="true" />
      <span className="phone__status" aria-hidden="true">
        <Battery />
      </span>

      <div className={`phone__content phone__content--${screen}`}>
        <div className="phone__clock">
          <span className="phone__date">{dateLabel(now)}</span>
          <span className="phone__time">{timeLabel(now)}</span>
        </div>
        <Widget widget={config.widget} accent={accent} />
      </div>

      {screen === 'home' ? (
        <div className="phone__dock" aria-hidden="true">
          <span className="phone__app phone__app--accent">
            <Smartphone />
          </span>
          <span className="phone__app">
            <Camera />
          </span>
          <span className="phone__app">
            <Music2 />
          </span>
          <span className="phone__app">
            <ImageIcon />
          </span>
        </div>
      ) : (
        <div className="phone__lock-actions" aria-hidden="true">
          <span className="phone__round">
            <Flashlight />
          </span>
          <span className="phone__round">
            <Camera />
          </span>
        </div>
      )}

      <span className="phone__indicator" aria-hidden="true" />
    </div>
  );
}
