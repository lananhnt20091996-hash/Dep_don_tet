// Lớp lưu trữ trừu tượng. Hiện dùng IndexedDB trên máy; sau này có thể thêm
// bộ đồng bộ cloud (Supabase/Firebase) bằng cách hiện thực giao diện CloudSync.
import type { BaseRecord } from '../types';

export const COLLECTIONS = [
  'children', 'measurements', 'schedules', 'englishClasses', 'englishHomework',
  'days', 'health', 'milestones', 'speech', 'lessons', 'settings',
] as const;
export type Collection = (typeof COLLECTIONS)[number];

export interface StoredRecord extends BaseRecord {
  [key: string]: unknown;
}

export interface BackupFile {
  app: 'nha-tri';
  version: 1;
  exportedAt: string;
  data: Partial<Record<Collection, StoredRecord[]>>;
}

/** Một thay đổi cần đẩy lên cloud. */
export interface Change {
  collection: Collection;
  record: StoredRecord;
}

/** Kho dữ liệu cục bộ. Xóa là "xóa mềm" (deleted = true) để đồng bộ được. */
export interface StorageAdapter {
  getAll(collection: Collection): Promise<StoredRecord[]>;
  put(collection: Collection, record: StoredRecord): Promise<void>;
  putMany(changes: Change[]): Promise<void>;
  /** Các bản ghi sửa sau thời điểm `since` (ms) – dùng cho đồng bộ. */
  changesSince(since: number): Promise<Change[]>;
  clear(): Promise<void>;
}

/**
 * Giao diện đồng bộ cloud (chưa bật). Hiện thực bằng Supabase hoặc Firebase:
 * - push: gửi các thay đổi cục bộ lên máy chủ
 * - pull: lấy các thay đổi từ máy chủ kể từ `since`
 * Quy tắc gộp: bản ghi có `updatedAt` lớn hơn sẽ thắng (xem mergeRecords).
 */
export interface CloudSync {
  readonly name: string;
  push(changes: Change[]): Promise<void>;
  pull(since: number): Promise<Change[]>;
}

/** Gộp hai danh sách bản ghi theo id: bản sửa sau cùng thắng. */
export function mergeRecords<T extends BaseRecord>(local: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const r of local) map.set(r.id, r);
  for (const r of incoming) {
    const cur = map.get(r.id);
    if (!cur || r.updatedAt >= cur.updatedAt) map.set(r.id, r);
  }
  return [...map.values()];
}
