import type { Post, StudioTheme, Wallpaper } from '../types';
import { wallpaperStyle } from '../lib/studio';
import { PhonePreview } from './PhonePreview';

export function ThemeScene({ theme, variant = 'card' }: { theme: StudioTheme; variant?: 'card' | 'modal' }) {
  return (
    <div className={`theme-scene theme-scene--${variant}`} style={wallpaperStyle(theme.home.wallpaper)}>
      <div className="theme-scene__glow" style={{ background: theme.home.accent.color }} />
      <div className="theme-scene__noise" />
      <div className="theme-scene__phones">
        <div className="theme-scene__phone">
          <PhonePreview config={theme.home} screen="home" />
        </div>
        {variant === 'modal' && (
          <div className="theme-scene__phone theme-scene__phone--lock">
            <PhonePreview config={theme.lock} screen="lock" />
          </div>
        )}
      </div>
    </div>
  );
}

function WallpaperArt({ wallpaper, title }: { wallpaper: Wallpaper; title: string }) {
  return (
    <div className="wallpaper-art" style={wallpaperStyle(wallpaper)}>
      <div className="wallpaper-art__scrim" />
      <span className="wallpaper-art__eyebrow">MODLAB / Обои</span>
      <strong className="wallpaper-art__title">{title}</strong>
      <span className="wallpaper-art__line" />
    </div>
  );
}

export function PostArtwork({ post, variant = 'card' }: { post: Post; variant?: 'card' | 'modal' }) {
  if (post.image) {
    return (
      <img
        className="artwork-image"
        src={post.image}
        alt={post.title}
        loading={variant === 'card' ? 'lazy' : 'eager'}
        decoding="async"
        draggable={false}
      />
    );
  }
  if (post.theme) {
    return <ThemeScene theme={post.theme} variant={variant} />;
  }
  if (post.wallpaper) {
    return <WallpaperArt wallpaper={post.wallpaper} title={post.title} />;
  }
  return <div className="artwork-fallback" />;
}
