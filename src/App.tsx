import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from './state/store';
import { go, useRoute } from './lib/router';
import { ConfirmHost, ToastHost } from './components/ui';
import { Lock } from './screens/Lock';
import { Today } from './screens/Today';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { More } from './screens/More';
import { HealthScreen } from './screens/HealthScreen';
import { LearnScreen } from './screens/LearnScreen';
import { LessonScreen } from './screens/SessionScreen';
import { DevelopScreen } from './screens/DevelopScreen';
import { ReportScreen } from './screens/ReportScreen';
import { BackupScreen, NumerologyScreen, RemindersScreen, SettingsScreen } from './screens/Extras';
import { dayBlocks } from './state/selectors';
import { dueReminders, showNotification } from './lib/notify';
import { nowMinutes, todayISO } from './lib/date';

const TABS = [
  { id: '', label: 'Hôm nay', icon: '🏠' },
  { id: 'suc-khoe', label: 'Sức khỏe', icon: '📈' },
  { id: 'phat-trien', label: 'Phát triển', icon: '🌱' },
  { id: 'hoc', label: 'Học tập', icon: '📖' },
  { id: 'them', label: 'Thêm', icon: '☰' },
];

/** Khóa lại nếu app bị ẩn quá 5 phút. */
const RELOCK_MS = 5 * 60 * 1000;

/** Cứ 30 giây kiểm tra lịch của hai bé và bắn thông báo cho các việc đến giờ nhắc. */
function useReminders(): void {
  const { data, settings, ready } = useStore();
  const last = useRef(nowMinutes());
  const sent = useRef(new Set<string>());
  useEffect(() => {
    if (!ready || !settings.notifyEnabled) return;
    const tick = () => {
      const now = nowMinutes();
      const date = todayISO();
      if (now < last.current) last.current = -1; // sang ngày mới
      const entries = data.children.map((c) => ({ childName: c.nickname, childId: c.id, blocks: dayBlocks(data, c, date) }));
      for (const r of dueReminders(entries, date, last.current, now, settings.notifyLeadMinutes, settings.notifyTypes)) {
        if (sent.current.has(r.key)) continue;
        sent.current.add(r.key);
        void showNotification(r.title, r.body, r.key);
      }
      last.current = now;
    };
    const t = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [data, settings, ready]);
}

function screenFor(route: string[]): ReactNode {
  const [a, b, c] = route;
  if (!a) return <Today />;
  if (a === 'suc-khoe') return <HealthScreen tab={b} />;
  if (a === 'phat-trien') return <DevelopScreen tab={b} initialChild={c} />;
  if (a === 'hoc') {
    if (b === 'hom-nay') return <LessonScreen key="hom-nay" mode={{ kind: 'hom-nay' }} />;
    if (b === 'buoi' && c) return <LessonScreen key={c} mode={{ kind: 'buoi', id: c }} />;
    if (b === 'nhat-ky' && c) return <LessonScreen key={c} mode={{ kind: 'sua', id: c }} />;
    return <LearnScreen tab={b} />;
  }
  if (a === 'them') {
    if (b === 'lich') return <ScheduleScreen />;
    if (b === 'bao-cao') return <ReportScreen />;
    if (b === 'than-so') return <NumerologyScreen />;
    if (b === 'nhac-viec') return <RemindersScreen />;
    if (b === 'sao-luu') return <BackupScreen />;
    if (b === 'cai-dat') return <SettingsScreen />;
    return <More />;
  }
  return <Today />;
}

export function App() {
  const { ready, sync } = useStore();
  const route = useRoute();
  const [unlocked, setUnlocked] = useState(false);
  const hiddenAt = useRef<number | null>(null);
  useReminders();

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
      <main className="app">
        {sync.failing && (
          <div className="note danger" role="alert" style={{ marginTop: 10 }}>
            {sync.stopped
              ? 'Thay đổi vừa rồi chưa lưu được vào tài khoản. Mẹ đóng trang rồi mở lại; nếu vẫn bị, báo cho người làm app.'
              : 'Chưa lưu được vào tài khoản – mẹ kiểm tra mạng. App sẽ tự lưu lại khi có mạng, mẹ đừng đóng trang vội.'}
          </div>
        )}
        {screenFor(route)}
      </main>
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
      <ConfirmHost />
    </>
  );
}
