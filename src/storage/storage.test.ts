import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { IndexedDbAdapter } from './indexeddb';
import { MemoryAdapter } from './memory';
import { exportBackup, importBackup, parseBackup } from './backup';
import { syncOnce } from './sync';
import { mergeRecords, type Change, type CloudSync, type StorageAdapter } from './types';

const adapters: [string, () => StorageAdapter][] = [
  ['IndexedDB', () => new IndexedDbAdapter(`test-${Math.random()}`)],
  ['bộ nhớ', () => new MemoryAdapter()],
];

describe.each(adapters)('kho dữ liệu %s', (_name, make) => {
  it('lưu, đọc theo loại, ghi đè theo id', async () => {
    const store = make();
    await store.put('days', { id: 'a', updatedAt: 1, note: 'cũ' });
    await store.put('days', { id: 'a', updatedAt: 2, note: 'mới' });
    await store.put('health', { id: 'a', updatedAt: 3 });
    expect(await store.getAll('days')).toEqual([{ id: 'a', updatedAt: 2, note: 'mới' }]);
    expect((await store.getAll('health')).length).toBe(1);
    expect((await store.changesSince(1)).length).toBe(2);
    expect((await store.changesSince(2)).length).toBe(1);
  });

  it('sao lưu rồi khôi phục giữ nguyên dữ liệu', async () => {
    const a = make();
    await a.putMany([
      { collection: 'children', record: { id: 'quoc-tri', updatedAt: 5, name: 'Quốc Trí' } },
      { collection: 'measurements', record: { id: 'm1', updatedAt: 6, heightCm: 109 } },
    ]);
    const text = JSON.stringify(await exportBackup(a));
    const b = make();
    await b.put('measurements', { id: 'cu', updatedAt: 1 });
    const n = await importBackup(b, parseBackup(text), 'thay-the');
    expect(n).toBe(2);
    expect(await b.getAll('children')).toEqual([{ id: 'quoc-tri', updatedAt: 5, name: 'Quốc Trí' }]);
    expect((await b.getAll('measurements')).map((r) => r.id)).toEqual(['m1']);
  });

  it('khôi phục kiểu gộp: bản sửa sau cùng thắng', async () => {
    const store = make();
    await store.put('days', { id: 'd1', updatedAt: 10, v: 'máy' });
    await store.put('days', { id: 'd2', updatedAt: 10, v: 'máy' });
    const backup = parseBackup(JSON.stringify({
      app: 'nha-tri', version: 1, exportedAt: 'x',
      data: { days: [{ id: 'd1', updatedAt: 20, v: 'file' }, { id: 'd2', updatedAt: 5, v: 'file' }, { id: 'd3', updatedAt: 1, v: 'file' }] },
    }));
    await importBackup(store, backup, 'gop');
    const byId = Object.fromEntries((await store.getAll('days')).map((r) => [r.id, r.v]));
    expect(byId).toEqual({ d1: 'file', d2: 'máy', d3: 'file' });
  });
});

describe('file sao lưu', () => {
  it('từ chối file lạ hoặc hỏng', () => {
    expect(() => parseBackup('không phải json')).toThrow('JSON');
    expect(() => parseBackup('{"app":"khac","data":{}}')).toThrow('Nhà Trí');
    expect(() => parseBackup('{"app":"nha-tri","version":1,"data":{"days":[{"id":1}]}}')).toThrow('bị hỏng');
  });
});

describe('đồng bộ (khung sẵn cho cloud)', () => {
  it('gộp theo updatedAt', () => {
    const merged = mergeRecords([{ id: 'a', updatedAt: 1 }], [{ id: 'a', updatedAt: 2 }, { id: 'b', updatedAt: 1 }]);
    expect(merged).toEqual([{ id: 'a', updatedAt: 2 }, { id: 'b', updatedAt: 1 }]);
  });
  it('đẩy thay đổi cục bộ và nhận thay đổi từ máy chủ', async () => {
    const store = new MemoryAdapter();
    await store.put('days', { id: 'local', updatedAt: 100 });
    await store.put('days', { id: 'both', updatedAt: 100, v: 'máy' });
    const pushed: Change[] = [];
    const cloud: CloudSync = {
      name: 'giả lập',
      push: async (c) => void pushed.push(...c),
      pull: async () => [
        { collection: 'days', record: { id: 'remote', updatedAt: 90 } },
        { collection: 'days', record: { id: 'both', updatedAt: 50, v: 'cloud' } },
      ],
    };
    const mark = await syncOnce(store, cloud, 0, 1234);
    expect(mark).toBe(1234);
    expect(pushed.map((c) => c.record.id).sort()).toEqual(['both', 'local']);
    const all = await store.getAll('days');
    expect(all.map((r) => r.id).sort()).toEqual(['both', 'local', 'remote']);
    expect(all.find((r) => r.id === 'both')!.v).toBe('máy');
  });
});
