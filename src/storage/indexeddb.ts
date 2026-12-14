// Lưu trữ cục bộ bằng IndexedDB. Tất cả bản ghi nằm trong một kho `records`,
// khóa là "<collection>/<id>" nên thêm loại dữ liệu mới không cần nâng phiên bản DB.
import { openDB, type IDBPDatabase } from 'idb';
import type { Change, Collection, StorageAdapter, StoredRecord } from './types';

const DB_NAME = 'nha-tri';
const STORE = 'records';

interface Row {
  key: string;
  collection: Collection;
  updatedAt: number;
  record: StoredRecord;
}

export class IndexedDbAdapter implements StorageAdapter {
  private dbPromise: Promise<IDBPDatabase>;

  constructor(name: string = DB_NAME) {
    this.dbPromise = openDB(name, 1, {
      upgrade(db) {
        const store = db.createObjectStore(STORE, { keyPath: 'key' });
        store.createIndex('collection', 'collection');
        store.createIndex('updatedAt', 'updatedAt');
      },
    });
  }

  async getAll(collection: Collection): Promise<StoredRecord[]> {
    const db = await this.dbPromise;
    const rows = (await db.getAllFromIndex(STORE, 'collection', collection)) as Row[];
    return rows.map((r) => r.record);
  }

  async put(collection: Collection, record: StoredRecord): Promise<void> {
    const db = await this.dbPromise;
    await db.put(STORE, toRow(collection, record));
  }

  async putMany(changes: Change[]): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction(STORE, 'readwrite');
    for (const c of changes) void tx.store.put(toRow(c.collection, c.record));
    await tx.done;
  }

  async changesSince(since: number): Promise<Change[]> {
    const db = await this.dbPromise;
    const rows = (await db.getAllFromIndex(STORE, 'updatedAt', IDBKeyRange.lowerBound(since, true))) as Row[];
    return rows.map((r) => ({ collection: r.collection, record: r.record }));
  }

  async clear(): Promise<void> {
    const db = await this.dbPromise;
    await db.clear(STORE);
  }
}

function toRow(collection: Collection, record: StoredRecord): Row {
  return { key: `${collection}/${record.id}`, collection, updatedAt: record.updatedAt, record };
}
