// Bộ định tuyến tối giản.
// - Bản PWA: dựa trên hash (#/hoc/buoi/t01b1) – chạy được trên mọi host tĩnh, nút Back của điện thoại hoạt động.
// - Bản chạy trong trang Claude: giữ đường đi trong bộ nhớ, vì trang nhúng không được đổi địa chỉ.
import { useEffect, useState } from 'react';
import { IS_ARTIFACT } from '../platform';

function parse(path: string): string[] {
  return path.replace(/^#?\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
}

/* ---------- đường đi trong bộ nhớ ---------- */
const stack: string[] = ['/'];
const listeners = new Set<() => void>();
function emit(): void {
  for (const l of listeners) l();
  window.scrollTo(0, 0);
}

function read(): string[] {
  return IS_ARTIFACT ? parse(stack[stack.length - 1]) : parse(window.location.hash);
}

export function useRoute(): string[] {
  const [route, setRoute] = useState<string[]>(read);
  useEffect(() => {
    if (IS_ARTIFACT) {
      const on = () => setRoute(read());
      listeners.add(on);
      return () => {
        listeners.delete(on);
      };
    }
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
  if (IS_ARTIFACT) {
    const next = path.replace(/^#/, '');
    if (stack[stack.length - 1] !== next) stack.push(next);
    if (stack.length > 50) stack.splice(0, stack.length - 50);
    emit();
    return;
  }
  window.location.hash = path.startsWith('#') ? path : `#${path}`;
}

export function back(fallback: string): void {
  if (IS_ARTIFACT) {
    if (stack.length > 1) stack.pop();
    else stack[0] = fallback;
    emit();
    return;
  }
  if (window.history.length > 1) window.history.back();
  else go(fallback);
}

/** Chuyển trang và thay luôn trang hiện tại trong lịch sử (bấm Back sẽ không quay lại trang vừa rời). */
export function replace(path: string): void {
  if (IS_ARTIFACT) {
    stack[stack.length - 1] = path.replace(/^#/, '');
    emit();
    return;
  }
  window.location.replace(`#${path.replace(/^#/, '')}`);
}
