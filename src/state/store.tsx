// Trạng thái toàn app: nạp dữ liệu từ kho lưu trữ vào bộ nhớ, mọi thay đổi đều ghi xuống kho.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type {
  Child, DayLog, EnglishClass, EnglishHomework, HealthEntry, LessonRecord, Measurement, MilestoneStatus,
  Schedule, Settings, SpeechLog,
} from '../types';
import { COLLECTIONS, type Change, type Collection, type StorageAdapter, type StoredRecord } from '../storage/types';
import { IndexedDbAdapter } from '../storage/indexeddb';
import { MemoryAdapter } from '../storage/memory';
import { ClaudeDbAdapter, type DbCollection, type SyncStatus } from '../storage/claudedb';
import { IS_ARTIFACT, claudeUse } from '../platform';
import { scheduleBands, seed } from '../data';
import { bandForAge, defaultBlocks, defaultSchoolBlocks, migrateSchedule, SCHEDULE_TEMPLATE_VERSION } from '../engine/schedule';
import { calcAge } from '../engine/age';
import { todayISO } from '../lib/date';

export interface AppData {
  children: Child[];
  measurements: Measurement[];
  schedules: Schedule[];
  englishClasses: EnglishClass[];
  englishHomework: EnglishHomework[];
  days: DayLog[];
  health: HealthEntry[];
  milestones: MilestoneStatus[];
  speech: SpeechLog[];
  lessons: LessonRecord[];
  settings: Settings[];
}

type RecordOf<C extends Collection> = AppData[C][number];

interface StoreApi {
  data: AppData;
  settings: Settings;
  ready: boolean;
  /** true nếu trình duyệt chặn IndexedDB và dữ liệu chỉ nằm tạm trong bộ nhớ */
  volatile: boolean;
  /** true nếu dữ liệu lưu theo tài khoản Claude (mở trên máy nào cũng thấy) */
  cloud: boolean;
  /** Tình trạng ghi lên tài khoản (chỉ có ở bản lưu theo tài khoản) */
  sync: SyncStatus;
  store: StorageAdapter;
  save<C extends Collection>(collection: C, record: Omit<RecordOf<C>, 'updatedAt'> & { updatedAt?: number }): Promise<void>;
  remove<C extends Collection>(collection: C, id: string): Promise<void>;
  reload(): Promise<void>;
}

const EMPTY: AppData = {
  children: [], measurements: [], schedules: [], englishClasses: [], englishHomework: [],
  days: [], health: [], milestones: [], speech: [], lessons: [], settings: [],
};

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  updatedAt: 0,
  notifyEnabled: false,
  notifyLeadMinutes: 5,
  notifyTypes: ['an-chinh', 'hoc', 'van-dong', 'ngu-trua', 'doc-truyen', 'di-ngu', 'tieng-anh'],
};

const Ctx = createContext<StoreApi | null>(null);

interface Opened {
  store: StorageAdapter;
  volatile: boolean;
  cloud: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Mở kho lưu theo tài khoản Claude và đọc xong toàn bộ dữ liệu. Ném lỗi (câu tiếng Việt) nếu chưa đọc được chắc chắn. */
async function openClaudeStore(): Promise<Opened> {
  const [db, user] = await Promise.all([
    claudeUse<{ collection(path: string): DbCollection }>('db'),
    claudeUse<{ id(): Promise<string | null> }>('user'),
  ]);
  const uid = db && user ? await user.id() : null;
  if (!db || !uid) {
    throw new Error('Chưa mở được nơi lưu dữ liệu. Mẹ kiểm tra đã đăng nhập Claude chưa, rồi bấm Thử lại.');
  }
  const store = new ClaudeDbAdapter(db.collection(`data/users/${uid}`));
  // Chỉ tin là "chưa có dữ liệu" khi máy chủ đã trả lời – bản lưu tạm trên máy có thể cũ hoặc rỗng.
  for (let attempt = 0; ; attempt++) {
    let confirmed = false;
    try {
      confirmed = await store.load();
    } catch {
      if (attempt >= 4) throw new Error('Chưa tải được dữ liệu. Mẹ kiểm tra mạng rồi bấm Thử lại.');
    }
    if (confirmed) break;
    if (attempt >= 4) {
      if ((await store.getAll('children')).length > 0) break; // dùng tạm bản đã lưu trên máy
      throw new Error('Chưa tải được dữ liệu. Mẹ kiểm tra mạng rồi bấm Thử lại.');
    }
    await sleep(1500 + attempt * 1000);
  }
  return { store, volatile: false, cloud: true };
}

async function openStore(): Promise<Opened> {
  if (IS_ARTIFACT) return openClaudeStore();
  try {
    if (typeof indexedDB !== 'undefined') return { store: new IndexedDbAdapter(), volatile: false, cloud: false };
  } catch {
    /* rơi xuống bộ nhớ tạm */
  }
  return { store: new MemoryAdapter(), volatile: true, cloud: false };
}

/** Dữ liệu khởi tạo lần đầu: hồ sơ hai bé, số đo ban đầu, lịch mặc định theo tuổi. */
export function buildSeed(today: string, now: number): Change[] {
  const changes: Change[] = [];
  for (const c of seed.children) {
    changes.push({ collection: 'children', record: { ...c, updatedAt: now } });
    const band = bandForAge(scheduleBands, calcAge(c.birthDate, today).totalMonths);
    changes.push({
      collection: 'schedules',
      record: {
        id: c.id, childId: c.id, bandId: band.id, blocks: defaultBlocks(band),
        schoolBlocks: defaultSchoolBlocks(band), schoolDays: seed.school.days,
        templateVersion: SCHEDULE_TEMPLATE_VERSION, updatedAt: now,
      } as unknown as StoredRecord,
    });
  }
  for (const e of seed.englishClasses) {
    changes.push({ collection: 'englishClasses', record: { ...e, id: `ta_${e.childId}_${e.weekday}`, updatedAt: now } });
  }
  for (const m of seed.measurements) {
    changes.push({ collection: 'measurements', record: { ...m, id: `${m.childId}_${m.date}`, updatedAt: now } });
  }
  changes.push({ collection: 'settings', record: { ...DEFAULT_SETTINGS, seeded: true, updatedAt: now } as unknown as StoredRecord });
  return changes;
}

const NO_SYNC: SyncStatus = { pending: 0, failing: false, stopped: false };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const [openError, setOpenError] = useState('');
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setOpenError('');
    setSlow(false);
    const timer = setTimeout(() => alive && setSlow(true), 10000);
    openStore().then(
      (o) => alive && setOpened(o),
      (e: Error) => alive && setOpenError(e.message || 'Chưa mở được dữ liệu.'),
    ).finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [attempt]);

  if (!opened) {
    return (
      <div className="lock">
        {openError ? (
          <>
            <p role="alert">{openError}</p>
            <button className="btn" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button>
          </>
        ) : (
          <>
            <p className="muted">Đang mở Nhà Trí…</p>
            {slow && <p className="muted small">Đang kết nối nơi lưu dữ liệu, lâu hơn thường lệ. Mẹ đợi thêm chút nhé.</p>}
          </>
        )}
      </div>
    );
  }
  return <LoadedStore opened={opened}>{children}</LoadedStore>;
}

function LoadedStore({ opened, children }: { opened: Opened; children: ReactNode }) {
  const { store, volatile, cloud } = opened;
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncStatus>(NO_SYNC);

  const reload = useCallback(async () => {
    const existing = await store.getAll('children');
    if (existing.length === 0) await store.putMany(buildSeed(todayISO(), Date.now()));
    // Nâng lịch đã lưu lên khung giờ mới (chỉ khi dữ liệu đang cầm là bản máy chủ đã xác nhận).
    if (!(store instanceof ClaudeDbAdapter) || store.confirmed) {
      for (const s of (await store.getAll('schedules')) as unknown as Schedule[]) {
        const next = s.deleted ? null : migrateSchedule(s);
        if (next) await store.put('schedules', { ...next, updatedAt: Date.now() } as unknown as StoredRecord);
      }
    }
    const next = {} as Record<Collection, StoredRecord[]>;
    for (const c of COLLECTIONS) next[c] = (await store.getAll(c)).filter((r) => !r.deleted);
    const loaded = next as unknown as AppData;
    loaded.children.sort((a, b) => a.birthDate.localeCompare(b.birthDate));
    setData(loaded);
    setReady(true);
  }, [store]);

  useEffect(() => {
    void reload();
    // Xin trình duyệt giữ dữ liệu lâu dài, không tự dọn khi máy đầy.
    if (!cloud) void navigator.storage?.persist?.();
  }, [reload, cloud]);

  useEffect(() => {
    if (!(store instanceof ClaudeDbAdapter)) return;
    store.onStatus = setSync;
    // Quay lại app sau khi để lâu: lấy lại dữ liệu mới nhất (phòng khi mẹ vừa sửa trên máy khác).
    let hiddenAt = 0;
    const on = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60000) {
        hiddenAt = 0;
        void store.load().then((ok) => { if (ok) void reload(); }, () => undefined);
      }
    };
    document.addEventListener('visibilitychange', on);
    return () => {
      store.onStatus = undefined;
      document.removeEventListener('visibilitychange', on);
    };
  }, [store, reload]);

  const save = useCallback<StoreApi['save']>(async (collection, record) => {
    const full = { ...record, updatedAt: Date.now() } as unknown as StoredRecord;
    setData((prev) => {
      const list = prev[collection] as unknown as StoredRecord[];
      const idx = list.findIndex((r) => r.id === full.id);
      const nextList = idx >= 0 ? list.map((r, i) => (i === idx ? full : r)) : [...list, full];
      return { ...prev, [collection]: nextList };
    });
    await store.put(collection, full);
  }, [store]);

  const remove = useCallback<StoreApi['remove']>(async (collection, id) => {
    let target: StoredRecord | undefined;
    setData((prev) => {
      const list = prev[collection] as unknown as StoredRecord[];
      target = list.find((r) => r.id === id);
      return { ...prev, [collection]: list.filter((r) => r.id !== id) };
    });
    const current = target ?? (await store.getAll(collection)).find((r) => r.id === id);
    if (current) await store.put(collection, { ...current, deleted: true, updatedAt: Date.now() });
  }, [store]);

  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(data.settings.find((s) => s.id === 'app') ?? {}) }), [data.settings]);

  const api = useMemo<StoreApi>(
    () => ({ data, settings, ready, volatile, cloud, sync, store, save, remove, reload }),
    [data, settings, ready, volatile, cloud, sync, store, save, remove, reload],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useStore(): StoreApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore phải nằm trong StoreProvider');
  return v;
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
