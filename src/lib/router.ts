// Bộ định tuyến tối giản dựa trên hash (#/hoc/buoi/t01b1) – chạy được trên mọi host tĩnh, nút Back của điện thoại hoạt động.
import { useEffect, useState } from 'react';

function read(): string[] {
  return window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
}

export function useRoute(): string[] {
  const [route, setRoute] = useState<string[]>(read);
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function go(path: string): void {
  window.location.hash = path.startsWith('#') ? path : `#${path}`;
}

export function back(fallback: string): void {
  if (window.history.length > 1) window.history.back();
  else go(fallback);
}
