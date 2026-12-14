// Khi mẹ dạy anh: gợi ý 3–4 việc cho em ngồi cạnh và 1–2 việc hai anh em làm chung.
import type { PlayActivity, Session, SiblingActivity } from '../types';

export interface SiblingPlan {
  forLittle: PlayActivity[];
  together: SiblingActivity[];
}

function rotate<T>(list: T[], start: number, count: number): T[] {
  const out: T[] = [];
  for (let i = 0; i < list.length && out.length < count; i++) out.push(list[(start + i) % list.length]);
  return out;
}

/**
 * @param sessionIndex vị trí của buổi học trong lộ trình (0, 1, 2…) – dùng để xoay vòng cho đỡ lặp
 * @param recentIds hoạt động đã gợi ý ở các buổi gần đây (tránh lặp)
 */
export function pickSiblingActivities(
  session: Session,
  sessionIndex: number,
  play: PlayActivity[],
  together: SiblingActivity[],
  recentIds: string[] = [],
): SiblingPlan {
  const recent = new Set(recentIds);
  const quiet = play.filter((a) => a.quiet);
  const freshQuiet = quiet.filter((a) => !recent.has(a.id));
  const quietPool = freshQuiet.length >= 4 ? freshQuiet : quiet;

  // Mỗi buổi lấy 4 việc, cố gắng khác nhóm kỹ năng để em đổi việc sau mỗi 8–10 phút.
  const forLittle: PlayActivity[] = [];
  const usedGroups = new Set<string>();
  const ordered = rotate(quietPool, (sessionIndex * 3) % Math.max(quietPool.length, 1), quietPool.length);
  for (const a of ordered) {
    if (forLittle.length >= 4) break;
    if (usedGroups.has(a.group) && ordered.length - ordered.indexOf(a) > 4 - forLittle.length) continue;
    forLittle.push(a);
    usedGroups.add(a.group);
  }
  for (const a of ordered) {
    if (forLittle.length >= 3) break;
    if (!forLittle.includes(a)) forLittle.push(a);
  }

  // Việc chung: ưu tiên việc khớp môn của buổi học, mỗi môn tối đa 1 việc.
  const subjects = session.parts.map((p) => p.subject as string);
  const matching = together.filter((t) => t.subjects.some((s) => subjects.includes(s)));
  const pool = matching.length ? matching : together;
  const fresh = pool.filter((t) => !recent.has(t.id));
  const togetherPool = fresh.length >= 2 ? fresh : pool;
  const picked = rotate(togetherPool, sessionIndex % Math.max(togetherPool.length, 1), 2);

  return { forLittle, together: picked };
}
