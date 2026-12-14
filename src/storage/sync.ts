// Khung đồng bộ cloud (chưa bật). Xem README mục "Đồng bộ cloud sau này".
import type { CloudSync, StorageAdapter } from './types';
import { mergeRecords } from './types';

/**
 * Đồng bộ hai chiều một lượt: đẩy thay đổi cục bộ, kéo thay đổi từ máy chủ, gộp theo updatedAt.
 * Trả về mốc thời gian để dùng cho lần đồng bộ sau.
 */
export async function syncOnce(store: StorageAdapter, cloud: CloudSync, since: number, now: number = Date.now()): Promise<number> {
  const local = await store.changesSince(since);
  if (local.length) await cloud.push(local);
  const remote = await cloud.pull(since);
  for (const change of remote) {
    const existing = (await store.getAll(change.collection)).filter((r) => r.id === change.record.id);
    const [winner] = mergeRecords(existing, [change.record]);
    if (winner === change.record) await store.put(change.collection, change.record);
  }
  return now;
}
