import { describe, expect, it } from 'vitest';
import { ClaudeDbAdapter, docKey, type DbCollection } from './claudedb';
import { exportBackup, importBackup } from './backup';
import type { StoredRecord } from './types';

type Body = Record<string, unknown>;

/** Kho giả lập đúng cách dùng của trang Claude: tài liệu theo tên, truy vấn where/orderBy/limit trên trường `k`. */
function fakeDb(opts: { failSets?: number; code?: string; cacheReads?: number } = {}) {
  const docs = new Map<string, Body>();
  const log: string[] = [];
  let failSets = opts.failSets ?? 0;
  let cacheReads = opts.cacheReads ?? 0;
  let active = 0;
  let maxActive = 0;
  const query = (after: string | null, limit: number) => ({
    where: (_f: string, _op: string, v: unknown) => query(String(v), limit),
    orderBy: () => query(after, limit),
    limit: (n: number) => query(after, n),
    async get() {
      if (cacheReads > 0) {
        cacheReads -= 1;
        return { docs: [], metadata: { fromCache: true } };
      }
      const keys = [...docs.keys()].sort().filter((k) => after === null || k > after).slice(0, limit);
      return {
        docs: keys.map((k) => ({ id: k, exists: true, data: () => Object.freeze(structuredClone(docs.get(k)!)), metadata: { fromCache: false } })),
        metadata: { fromCache: false },
      };
    },
  });
  const col: DbCollection = {
    ...query(null, 1000),
    doc: (id: string) => ({
      async set(data: Body) {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 1));
        active -= 1;
        if (failSets > 0) {
          failSets -= 1;
          throw { code: opts.code ?? 'unavailable', message: 'thử lỗi' };
        }
        log.push(`set ${id}`);
        docs.set(id, structuredClone(data));
      },
      async delete() {
        log.push(`delete ${id}`);
        docs.delete(id);
      },
    }),
  };
  return { col, docs, log, maxActive: () => maxActive };
}

const rec = (id: string, extra: Record<string, unknown> = {}): StoredRecord => ({ id, updatedAt: 1, ...extra });

describe('lưu theo tài khoản Claude', () => {
  it('mỗi bản ghi một tài liệu, ghi lần lượt, mở lại đọc đủ', async () => {
    const db = fakeDb();
    const a = new ClaudeDbAdapter(db.col);
    expect(await a.load()).toBe(true);
    await a.putMany([
      { collection: 'children', record: rec('quoc-tri', { name: 'Quốc Trí' }) },
      { collection: 'days', record: rec('quoc-tri_2026-12-14', { note: { memo: undefined, eat: 'tot' } }) },
    ]);
    // Đọc lại ngay được dù máy chủ chưa ghi xong.
    expect((await a.getAll('children')).map((r) => r.id)).toEqual(['quoc-tri']);
    await a.flush();
    expect([...db.docs.keys()].sort()).toEqual(['children.quoc-tri', 'days.quoc-tri_2026-12-14']);
    expect(db.docs.get('children.quoc-tri')).toMatchObject({ k: 'children.quoc-tri', c: 'children', u: 1, r: { name: 'Quốc Trí' } });
    expect(db.maxActive()).toBe(1);

    const b = new ClaudeDbAdapter(db.col);
    await b.load();
    expect((await b.getAll('days'))[0]).toMatchObject({ id: 'quoc-tri_2026-12-14', note: { eat: 'tot' } });
    // Bản đọc về phải sửa được (không phải đồ đóng băng của trang chủ).
    expect(Object.isFrozen((await b.getAll('days'))[0])).toBe(false);
  });

  it('đọc hết khi có nhiều hơn một trang tài liệu', async () => {
    const db = fakeDb();
    for (let i = 0; i < 1203; i++) {
      const id = `d${String(i).padStart(4, '0')}`;
      db.docs.set(`days.${id}`, { k: `days.${id}`, c: 'days', u: 1, r: rec(id) });
    }
    const a = new ClaudeDbAdapter(db.col);
    await a.load();
    expect((await a.getAll('days')).length).toBe(1203);
  });

  it('bản lưu tạm (chưa được máy chủ xác nhận) thì báo chưa chắc chắn', async () => {
    const db = fakeDb({ cacheReads: 1 });
    db.docs.set('children.x', { k: 'children.x', c: 'children', u: 1, r: rec('x') });
    const a = new ClaudeDbAdapter(db.col);
    expect(await a.load()).toBe(false);
    expect(a.confirmed).toBe(false);
    expect(await a.getAll('children')).toEqual([]);
    expect(await a.load()).toBe(true);
    expect((await a.getAll('children')).length).toBe(1);
  });

  it('sửa liên tiếp một bản ghi chỉ giữ bản cuối; mất mạng thì tự ghi lại', async () => {
    const db = fakeDb({ failSets: 2 });
    const a = new ClaudeDbAdapter(db.col, 1);
    const seen: boolean[] = [];
    a.onStatus = (s) => seen.push(s.failing);
    await a.load();
    for (let i = 1; i <= 5; i++) await a.put('days', rec('d1', { n: i, updatedAt: i }));
    await a.flush();
    expect(db.docs.get('days.d1')).toMatchObject({ u: 5, r: { n: 5 } });
    expect(db.log.filter((l) => l === 'set days.d1').length).toBeLessThanOrEqual(2);
    expect(seen).toContain(true);
    expect(seen[seen.length - 1]).toBe(false);
  });

  it('máy chủ từ chối hẳn thì dừng, không ghi lặp vô hạn', async () => {
    const db = fakeDb({ failSets: 99, code: 'quota_exceeded' });
    const a = new ClaudeDbAdapter(db.col, 1);
    let last = { pending: 0, failing: false, stopped: false };
    a.onStatus = (s) => { last = s; };
    await a.load();
    await a.put('days', rec('d1'));
    await a.flush();
    expect(last.stopped).toBe(true);
    expect(last.pending).toBe(1);
    expect(db.docs.size).toBe(0);
  });

  it('khôi phục "thay thế": xóa tài liệu cũ, ghi dữ liệu trong file', async () => {
    const db = fakeDb();
    const a = new ClaudeDbAdapter(db.col);
    await a.load();
    await a.put('children', rec('a'));
    await a.put('health', rec('cu'));
    await a.flush();
    const backup = await exportBackup(a);
    await a.put('health', rec('moi'));
    await importBackup(a, { ...backup, data: { children: [rec('a', { updatedAt: 9 })] } }, 'thay-the');
    await a.flush();
    expect([...db.docs.keys()]).toEqual(['children.a']);
    expect(db.docs.get('children.a')).toMatchObject({ u: 9 });
    await a.load();
    expect(await a.getAll('health')).toEqual([]);
  });

  it('tên tài liệu chỉ dùng ký tự được phép', () => {
    expect(docKey('days', 'quoc-tri_2026-12-14')).toBe('days.quoc-tri_2026-12-14');
    expect(docKey('health', 'a b/ç')).toMatch(/^health\.[A-Za-z0-9_\-.~:@+]+$/);
    expect(docKey('health', 'a b')).not.toBe(docKey('health', 'a+b'));
  });
});
