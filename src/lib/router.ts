import { useEffect, useState } from 'react';

export type Route =
  | { name: 'feed' }
  | { name: 'studio' }
  | { name: 'saved' }
  | { name: 'authors' }
  | { name: 'author'; handle: string }
  | { name: 'post'; id: string }
  | { name: 'notfound' };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').split('?')[0];
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 0) return { name: 'feed' };
  if (parts[0] === 'studio') return { name: 'studio' };
  if (parts[0] === 'saved') return { name: 'saved' };
  if (parts[0] === 'authors') return { name: 'authors' };
  if (parts[0] === 'u' && parts[1]) return { name: 'author', handle: decodeURIComponent(parts[1]) };
  if (parts[0] === 'p' && parts[1]) return { name: 'post', id: parts[1] };
  return { name: 'notfound' };
}

export function navigate(path: string): void {
  const next = `#${path.startsWith('/') ? path : `/${path}`}`;
  if (window.location.hash === next) return;
  window.location.hash = next;
}

export function postPath(id: string): string {
  return `/p/${id}`;
}

export function authorPath(handle: string): string {
  return `/u/${encodeURIComponent(handle)}`;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
