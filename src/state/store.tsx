// Trạng thái toàn app: nạp dữ liệu từ kho lưu trữ vào bộ nhớ, mọi thay đổi đều ghi xuống kho.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type {
  Child, DayLog, EnglishClass, EnglishHomework, HealthEntry, LessonRecord, Measurement, MilestoneStatus,
  Schedule, Settings, SpeechLog,
} from '../types';
import { COLLECTIONS, type Change, type Collection, type StorageAdapter, type StoredRecord } from '../storage/types';
import { IndexedDbAdapter } from '../storage/indexeddb';
import { MemoryAdapter } from '../storage/memory';
import { scheduleBands, seed } from '../data';
import { bandForAge, defaultBlocks } from '../engine/schedule';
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

function createAdapter(): { store: StorageAdapter; volatile: boolean } {
  try {
    if (typeof indexedDB !== 'undefined') return { store: new IndexedDbAdapter(), volatile: false };
  } catch {
    /* rơi xuống bộ nhớ tạm */
  }
  return { store: new MemoryAdapter(), volatile: true };
}

/** Dữ liệu khởi tạo lần đầu: hồ sơ hai bé, số đo ban đầu, lịch mặc định theo tuổi. */
export function buildSeed(today: string, now: number): Change[] {
  const changes: Change[] = [];
  for (const c of seed.children) {
    changes.push({ collection: 'children', record: { ...c, updatedAt: now } });
    const band = bandForAge(scheduleBands, calcAge(c.birthDate, today).totalMonths);
    changes.push({
      collection: 'schedules',
      record: { id: c.id, childId: c.id, bandId: band.id, blocks: defaultBlocks(band), updatedAt: now } as unknown as StoredRecord,
    });
  }
  for (const m of seed.measurements) {
    changes.push({ collection: 'measurements', record: { ...m, id: `${m.childId}_${m.date}`, updatedAt: now } });
  }
  changes.push({ collection: 'settings', record: { ...DEFAULT_SETTINGS, seeded: true, updatedAt: now } as unknown as StoredRecord });
  return changes;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [{ store, volatile }] = useState(createAdapter);
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);

  const reload = useCallback(async () => {
    const existing = await store.getAll('children');
    if (existing.length === 0) await store.putMany(buildSeed(todayISO(), Date.now()));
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
    void navigator.storage?.persist?.();
  }, [reload]);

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
    () => ({ data, settings, ready, volatile, store, save, remove, reload }),
    [data, settings, ready, volatile, store, save, remove, reload],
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
