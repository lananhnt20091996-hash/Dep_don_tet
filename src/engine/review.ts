// Lộ trình tiền tiểu học: tìm buổi kế tiếp và chọn nội dung cần ôn đưa vào buổi sau.
import type { LessonRecord, Rating, ReviewItem, Session } from '../types';

const SUBJECT_SUFFIX: Record<string, string> = { 'tieng-viet': 'tv', toan: 'toan', viet: 'viet' };

function sortRecords(records: LessonRecord[]): LessonRecord[] {
  return records.filter((r) => !r.deleted).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
}

/** Buổi kế tiếp chưa học (theo thứ tự lộ trình). undefined nếu đã học hết. */
export function nextSession(sessions: Session[], records: LessonRecord[]): Session | undefined {
  const done = new Set(records.filter((r) => !r.deleted).map((r) => r.sessionId));
  return sessions.find((s) => !done.has(s.id));
}

/**
 * Trạng thái mới nhất của từng mục ôn: lấy theo lần chấm gần nhất
 * (chấm lúc học buổi đó, hoặc chấm lại khi mục được ôn ở buổi sau).
 */
export function reviewStatus(sessions: Session[], records: LessonRecord[]): Map<string, { rating: Rating; order: number }> {
  const status = new Map<string, { rating: Rating; order: number }>();
  const byId = new Map(sessions.map((s) => [s.id, s]));
  sortRecords(records).forEach((rec, order) => {
    const session = byId.get(rec.sessionId);
    if (session) {
      for (const item of session.reviewItems) {
        const rating = rec.ratings[item.subject];
        if (rating) status.set(item.id, { rating, order });
      }
    }
    for (const [itemId, rating] of Object.entries(rec.reviewed ?? {})) {
      status.set(itemId, { rating, order });
    }
  });
  return status;
}

export interface ReviewPick extends ReviewItem {
  fromSessionId: string;
  fromTitle: string;
  reason: 'can-on' | 'on-cach-quang';
}

/**
 * Chọn tối đa `max` mục ôn cho buổi sắp học:
 * 1. Các mục đang "cần ôn", mục bị đánh dấu lâu nhất đứng trước (để không mục nào bị bỏ quên).
 * 2. Nếu không có mục cần ôn: thêm 1 mục ôn cách quãng từ buổi đã học cách đây khoảng 5 buổi.
 */
export function pickReviewItems(sessions: Session[], records: LessonRecord[], max = 3): ReviewPick[] {
  const status = reviewStatus(sessions, records);
  const picks: ReviewPick[] = [];
  const itemIndex = new Map<string, { item: ReviewItem; session: Session }>();
  for (const s of sessions) for (const item of s.reviewItems) itemIndex.set(item.id, { item, session: s });

  const needing = [...status.entries()]
    .filter(([, st]) => st.rating === 'can-on')
    .sort((a, b) => a[1].order - b[1].order);
  for (const [itemId] of needing) {
    const found = itemIndex.get(itemId);
    if (!found) continue;
    picks.push({ ...found.item, fromSessionId: found.session.id, fromTitle: found.session.title, reason: 'can-on' });
    if (picks.length >= max) return picks;
  }

  if (picks.length === 0) {
    const done = sortRecords(records).map((r) => r.sessionId);
    const spacedId = done[done.length - 5];
    const session = sessions.find((s) => s.id === spacedId);
    if (session) {
      const item = session.reviewItems[done.length % session.reviewItems.length];
      if (item) picks.push({ ...item, fromSessionId: session.id, fromTitle: session.title, reason: 'on-cach-quang' });
    }
  }
  return picks;
}

export interface Progress {
  done: number;
  total: number;
  percent: number;
  currentWeek: number;
  needReview: number;
}

export function curriculumProgress(sessions: Session[], records: LessonRecord[]): Progress {
  const doneIds = new Set(records.filter((r) => !r.deleted).map((r) => r.sessionId));
  const done = sessions.filter((s) => doneIds.has(s.id)).length;
  const next = nextSession(sessions, records);
  const needReview = [...reviewStatus(sessions, records).values()].filter((s) => s.rating === 'can-on').length;
  return {
    done,
    total: sessions.length,
    percent: sessions.length ? Math.round((done / sessions.length) * 100) : 0,
    currentWeek: next ? next.week : sessions[sessions.length - 1]?.week ?? 1,
    needReview,
  };
}

export function reviewItemId(sessionId: string, subject: string): string {
  return `${sessionId}-${SUBJECT_SUFFIX[subject] ?? subject}`;
}
