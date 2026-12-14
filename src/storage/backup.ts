// Sao lưu / khôi phục toàn bộ dữ liệu ra file JSON.
import { COLLECTIONS, mergeRecords, type BackupFile, type Change, type Collection, type StorageAdapter, type StoredRecord } from './types';

export async function exportBackup(store: StorageAdapter, now: Date = new Date()): Promise<BackupFile> {
  const data: BackupFile['data'] = {};
  for (const c of COLLECTIONS) data[c] = await store.getAll(c);
  return { app: 'nha-tri', version: 1, exportedAt: now.toISOString(), data };
}

export function parseBackup(text: string): BackupFile {
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error('File không phải là JSON hợp lệ.');
  }
  const b = obj as Partial<BackupFile>;
  if (!b || b.app !== 'nha-tri' || typeof b.data !== 'object' || b.data === null) {
    throw new Error('Đây không phải file sao lưu của Nhà Trí.');
  }
  if (b.version !== 1) throw new Error('File sao lưu thuộc phiên bản app mới hơn.');
  for (const [name, list] of Object.entries(b.data)) {
    if (!(COLLECTIONS as readonly string[]).includes(name)) continue;
    if (!Array.isArray(list) || list.some((r) => !r || typeof r.id !== 'string' || typeof r.updatedAt !== 'number')) {
      throw new Error(`Dữ liệu "${name}" trong file bị hỏng.`);
    }
  }
  return b as BackupFile;
}

/**
 * Khôi phục từ file sao lưu.
 * - 'thay-the': xóa dữ liệu hiện có, dùng đúng dữ liệu trong file.
 * - 'gop': giữ cả hai, bản ghi trùng id thì bản sửa sau cùng thắng.
 */
export async function importBackup(store: StorageAdapter, backup: BackupFile, mode: 'thay-the' | 'gop'): Promise<number> {
  const changes: Change[] = [];
  for (const c of COLLECTIONS) {
    const incoming = (backup.data[c] ?? []) as StoredRecord[];
    const records = mode === 'gop' ? mergeRecords(await store.getAll(c), incoming) : incoming;
    for (const record of records) changes.push({ collection: c as Collection, record });
  }
  if (mode === 'thay-the') await store.clear();
  await store.putMany(changes);
  return changes.length;
}
