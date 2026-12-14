// Lưu trữ theo tài khoản Claude (dùng khi app chạy trong trang claude.ai).
// Mỗi bản ghi là một tài liệu riêng trong vùng riêng tư của người dùng: data/users/<id>/<collection>.<recordId>
// Đọc toàn bộ một lần lúc mở app rồi giữ trong bộ nhớ; mọi thay đổi ghi lần lượt lên máy chủ (từng tài liệu một).
import type { Change, Collection, StorageAdapter, StoredRecord } from './types';
import { COLLECTIONS } from './types';

interface Snapshot {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
  metadata: { fromCache: boolean };
}
interface QuerySnapshot {
  docs: Snapshot[];
  metadata: { fromCache: boolean };
}
interface DocRef {
  set(data: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
}
interface Query {
  where(field: string, op: string, value: unknown): Query;
  orderBy(field: string, dir?: 'asc' | 'desc'): Query;
  limit(n: number): Query;
  get(): Promise<QuerySnapshot>;
}
export interface DbCollection extends Query {
  doc(id: string): DocRef;
}

export interface SyncStatus {
  /** Số thay đổi đang chờ ghi lên máy chủ */
  pending: number;
  /** Có lần ghi vừa thất bại (app sẽ tự thử lại, trừ khi `stopped`) */
  failing: boolean;
  /** Máy chủ từ chối hẳn (hết quyền, hết chỗ…) – không thử lại nữa */
  stopped: boolean;
}

const PAGE = 500;
/** Lỗi không thể tự hết khi thử lại. */
const TERMINAL = new Set(['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error']);

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Tên tài liệu chỉ được chứa chữ, số và _ - . ~ : @ + */
export function docKey(collection: Collection, id: string): string {
  const safe = id.replace(/[^A-Za-z0-9_\-.~:@]/g, (ch) => `+${ch.codePointAt(0)!.toString(16)}`);
  return `${collection}.${safe}`.slice(0, 190);
}

export class ClaudeDbAdapter implements StorageAdapter {
  private rows = new Map<string, Change>();
  /** Thay đổi đang chờ ghi; null = xóa tài liệu. */
  private queue = new Map<string, Change | null>();
  private running = false;
  private status: SyncStatus = { pending: 0, failing: false, stopped: false };
  private idle: (() => void)[] = [];
  /** false nếu dữ liệu đang giữ mới chỉ là bản lưu tạm, chưa được máy chủ xác nhận. */
  confirmed = false;
  onStatus?: (s: SyncStatus) => void;

  constructor(private col: DbCollection, private retryDelayMs = 2000) {}

  /** Đọc toàn bộ dữ liệu từ máy chủ. Trả về true nếu máy chủ đã xác nhận (không phải bản lưu tạm). */
  async load(): Promise<boolean> {
    const next = new Map<string, Change>();
    let confirmed = true;
    let last = '';
    for (;;) {
      const q = last ? this.col.where('k', '>', last).orderBy('k').limit(PAGE) : this.col.orderBy('k').limit(PAGE);
      const snap = await q.get();
      if (snap.metadata?.fromCache) confirmed = false;
      for (const d of snap.docs) {
        const body = d.data();
        if (!d.exists || !body) continue;
        const collection = body.c as Collection;
        const record = body.r as StoredRecord | undefined;
        const key = typeof body.k === 'string' ? body.k : d.id;
        if (!record || !(COLLECTIONS as readonly string[]).includes(collection)) continue;
        // Bản lấy về là đồ đóng băng của trang chủ – chép ra để app sửa được.
        next.set(key, { collection, record: JSON.parse(JSON.stringify(record)) as StoredRecord });
        if (key > last) last = key;
      }
      if (snap.docs.length < PAGE) break;
    }
    // Thay đổi chưa kịp ghi lên máy chủ vẫn là bản mới nhất.
    for (const [key, change] of this.queue) {
      if (change) next.set(key, change);
      else next.delete(key);
    }
    this.rows = next;
    this.confirmed = confirmed;
    return confirmed;
  }

  async getAll(collection: Collection): Promise<StoredRecord[]> {
    const out: StoredRecord[] = [];
    for (const c of this.rows.values()) if (c.collection === collection) out.push(c.record);
    return out;
  }

  async put(collection: Collection, record: StoredRecord): Promise<void> {
    const key = docKey(collection, record.id);
    // Bỏ các giá trị undefined, chỉ giữ JSON thuần.
    const change: Change = { collection, record: JSON.parse(JSON.stringify(record)) as StoredRecord };
    this.rows.set(key, change);
    this.enqueue(key, change);
  }

  async putMany(changes: Change[]): Promise<void> {
    for (const c of changes) await this.put(c.collection, c.record);
  }

  async changesSince(since: number): Promise<Change[]> {
    return [...this.rows.values()].filter((c) => c.record.updatedAt > since);
  }

  async clear(): Promise<void> {
    for (const key of this.rows.keys()) this.enqueue(key, null);
    this.rows.clear();
  }

  /** Chờ đến khi mọi thay đổi đã ghi xong (hoặc bị máy chủ từ chối hẳn). */
  flush(): Promise<void> {
    if (!this.running && this.queue.size === 0) return Promise.resolve();
    return new Promise((resolve) => this.idle.push(resolve));
  }

  private enqueue(key: string, change: Change | null): void {
    this.queue.set(key, change);
    this.report({});
    void this.pump();
  }

  private report(patch: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...patch, pending: this.queue.size };
    this.onStatus?.(this.status);
  }

  private async pump(): Promise<void> {
    if (this.running || this.status.stopped) return;
    this.running = true;
    let failures = 0;
    while (this.queue.size > 0) {
      const [key, change] = this.queue.entries().next().value as [string, Change | null];
      this.queue.delete(key);
      try {
        const ref = this.col.doc(key);
        if (change) await ref.set({ k: key, c: change.collection, u: change.record.updatedAt, r: change.record });
        else await ref.delete();
        failures = 0;
        this.report({ failing: false });
      } catch (e) {
        const code = (e as { code?: string }).code ?? 'unavailable';
        // Nếu trong lúc ghi đã có bản mới hơn của cùng tài liệu thì giữ bản mới.
        if (!this.queue.has(key)) this.queue.set(key, change);
        if (TERMINAL.has(code)) {
          console.error('Không ghi được dữ liệu:', code, (e as { message?: string }).message);
          this.report({ failing: true, stopped: true });
          break;
        }
        failures += 1;
        this.report({ failing: true });
        await sleep(Math.min(30000, this.retryDelayMs * 2 ** Math.min(failures - 1, 4)));
      }
    }
    this.running = false;
    this.report({});
    for (const resolve of this.idle.splice(0)) resolve();
  }
}
