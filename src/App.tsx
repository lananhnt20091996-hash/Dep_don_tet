import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from './state/store';
import { go, useRoute } from './lib/router';
import { ToastHost } from './components/ui';
import { Lock } from './screens/Lock';
import { Today } from './screens/Today';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { More } from './screens/More';
import { HealthScreen } from './screens/HealthScreen';
import { LearnScreen } from './screens/LearnScreen';
import { SessionScreen } from './screens/SessionScreen';

const TABS = [
  { id: '', label: 'Hôm nay', icon: '🏠' },
  { id: 'suc-khoe', label: 'Sức khỏe', icon: '📈' },
  { id: 'phat-trien', label: 'Phát triển', icon: '🌱' },
  { id: 'hoc', label: 'Học tập', icon: '📖' },
  { id: 'them', label: 'Thêm', icon: '☰' },
];

/** Khóa lại nếu app bị ẩn quá 5 phút. */
const RELOCK_MS = 5 * 60 * 1000;

function Soon() {
  return <div className="card muted">Phần này đang được hoàn thiện.</div>;
}

function screenFor(route: string[]): ReactNode {
  const [a, b, c] = route;
  if (!a) return <Today />;
  if (a === 'suc-khoe') return <HealthScreen tab={b} />;
  if (a === 'hoc') return b === 'buoi' && c ? <SessionScreen key={c} id={c} /> : <LearnScreen tab={b} />;
  if (a === 'them') {
    if (b === 'lich') return <ScheduleScreen />;
    if (!b) return <More />;
  }
  return <Soon />;
}

export function App() {
  const { ready } = useStore();
  const route = useRoute();
  const [unlocked, setUnlocked] = useState(false);
  const hiddenAt = useRef<number | null>(null);

  useEffect(() => {
    const on = () => {
      if (document.hidden) hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > RELOCK_MS) setUnlocked(false);
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  if (!ready) return <div className="lock muted">Đang mở Nhà Trí…</div>;
  if (!unlocked) return <Lock onUnlock={() => setUnlocked(true)} />;

  const tab = route[0] ?? '';
  return (
    <>
      <main className="app">{screenFor(route)}</main>
      <nav className="nav" aria-label="Điều hướng chính">
        <div className="nav-inner">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(`/${t.id}`)}>
              <span className="ic" aria-hidden>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      <ToastHost />
    </>
  );
}
