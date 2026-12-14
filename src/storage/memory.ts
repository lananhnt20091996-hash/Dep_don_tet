// Kho dữ liệu trong bộ nhớ: dùng cho test và khi trình duyệt chặn IndexedDB (dữ liệu sẽ mất khi đóng app).
import type { Change, Collection, StorageAdapter, StoredRecord } from './types';

export class MemoryAdapter implements StorageAdapter {
  private rows = new Map<string, Change>();

  async getAll(collection: Collection): Promise<StoredRecord[]> {
    return [...this.rows.values()].filter((c) => c.collection === collection).map((c) => c.record);
  }
  async put(collection: Collection, record: StoredRecord): Promise<void> {
    this.rows.set(`${collection}/${record.id}`, { collection, record });
  }
  async putMany(changes: Change[]): Promise<void> {
    for (const c of changes) await this.put(c.collection, c.record);
  }
  async changesSince(since: number): Promise<Change[]> {
    return [...this.rows.values()].filter((c) => c.record.updatedAt > since);
  }
  async clear(): Promise<void> {
    this.rows.clear();
  }
}
