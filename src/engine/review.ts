// Lộ trình học LINH ĐỘNG: mỗi môn đi theo nhịp riêng của con.
// - Mỗi nhiệm vụ (một phần Tiếng Việt / Toán / Tập viết) được mẹ chấm: Tốt · Cần ôn · Chưa được (học lại) và ghi chú.
// - Bài hôm sau soạn từ kết quả đó: phần "chưa được" thì học lại, phần đã qua thì sang phần kế, phần "cần ôn" thì ôn 2–3 phút.
import type { CurriculumPart, LessonRecord, PartLog, PartResult, Rating, ReviewItem, Session, Subject } from '../types';

export const SUBJECTS: Subject[] = ['tieng-viet', 'toan', 'viet'];
const SUBJECT_SUFFIX: Record<string, string> = { 'tieng-viet': 'tv', toan: 'toan', viet: 'viet' };

/** Mã của một nhiệm vụ = mã buổi gốc + môn (trùng với mã mục ôn), ví dụ "t01b2-viet". */
export function partId(sessionId: string, subject: string): string {
  return `${sessionId}-${SUBJECT_SUFFIX[subject] ?? subject}`;
}
export const reviewItemId = partId;

/** Một nhiệm vụ trong kho giáo án, đặt trên "đường ray" của môn đó. */
export interface TrackItem {
  partId: string;
  subject: Subject;
  /** Thứ tự trong môn (0…59) */
  index: number;
  session: Session;
  part: CurriculumPart;
  goal?: string;
  review?: ReviewItem;
}

export function buildTracks(sessions: Session[]): Record<Subject, TrackItem[]> {
  const tracks: Record<Subject, TrackItem[]> = { 'tieng-viet': [], toan: [], viet: [] };
  for (const session of sessions) {
    session.parts.forEach((part, i) => {
      const id = partId(session.id, part.subject);
      const track = tracks[part.subject];
      track.push({
        partId: id, subject: part.subject, index: track.length, session, part,
        goal: session.goals.length === session.parts.length ? session.goals[i] : undefined,
        review: session.reviewItems.find((r) => r.id === id),
      });
    });
  }
  return tracks;
}

function sortRecords(records: LessonRecord[]): LessonRecord[] {
  return records.filter((r) => !r.deleted).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
}

/** Kết quả từng nhiệm vụ của một lần ngồi học. Bản ghi kiểu cũ (chấm theo cả buổi) được đổi sang kiểu mới. */
export function logsOf(record: LessonRecord, sessionsById: Map<string, Session>): PartLog[] {
  if (record.parts) return record.parts;
  const session = record.sessionId ? sessionsById.get(record.sessionId) : undefined;
  if (!session || !record.ratings) return [];
  return session.parts.flatMap((p) => {
    const result = record.ratings?.[p.subject];
    return result ? [{ partId: partId(session.id, p.subject), subject: p.subject, result, skipped: record.skipped?.includes(p.subject) || undefined }] : [];
  });
}

export interface PartState {
  result: PartResult;
  skipped: boolean;
  note?: string;
  /** Ngày chấm gần nhất */
  date: string;
  /** Số lần đã học phần này */
  attempts: number;
  /** Thứ tự của lần ngồi học gần nhất có chấm phần này (để xếp mục cần ôn lâu nhất lên trước) */
  order: number;
}

/** Trạng thái mới nhất của từng nhiệm vụ: lấy theo lần chấm gần nhất (kể cả khi được ôn lại ở buổi sau). */
export function partStatus(sessions: Session[], records: LessonRecord[]): Map<string, PartState> {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const status = new Map<string, PartState>();
  sortRecords(records).forEach((rec, order) => {
    for (const log of logsOf(rec, byId)) {
      const prev = status.get(log.partId);
      status.set(log.partId, {
        result: log.result, skipped: !!log.skipped, note: log.note ?? prev?.note,
        date: rec.date, attempts: (prev?.attempts ?? 0) + 1, order,
      });
    }
    for (const [itemId, rating] of Object.entries(rec.reviewed ?? {})) {
      const prev = status.get(itemId);
      status.set(itemId, { result: rating, skipped: false, note: prev?.note, date: rec.date, attempts: prev?.attempts ?? 1, order });
    }
  });
  return status;
}

/** Đã qua = Tốt hoặc Cần ôn (đi tiếp, phần cần ôn sẽ được ôn ngắn). "Chưa được" thì học lại. */
export function passed(state: PartState | undefined): boolean {
  return !!state && state.result !== 'hoc-lai';
}

export type Pace = 'nhanh' | 'vua' | 'cham';

/** Nhịp tiếp thu của một môn, nhìn vào 4 lần chấm gần nhất. */
export function paceOf(sessions: Session[], records: LessonRecord[], subject: Subject): Pace {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const recent = sortRecords(records).flatMap((r) => logsOf(r, byId)).filter((l) => l.subject === subject).slice(-4);
  if (recent.filter((l) => l.result === 'hoc-lai').length >= 2) return 'cham';
  if (recent.filter((l) => l.skipped).length >= 2) return 'nhanh';
  return 'vua';
}

export interface PlanItem {
  item: TrackItem;
  /** Học lại phần hôm trước chấm "chưa được" */
  repeat: boolean;
  attempts: number;
  /** Lần chấm gần nhất của CHÍNH phần này (khi học lại) hoặc của phần liền trước trong môn – để mẹ có hướng dạy */
  last?: { date: string; result: PartResult; note?: string; content: string; samePart: boolean };
}

/** Phần kế tiếp chưa qua của một môn, tính từ vị trí `from`, bỏ các phần trong `exclude`. */
export function nextInTrack(track: TrackItem[], status: Map<string, PartState>, from = 0, exclude: Set<string> = new Set()): TrackItem | undefined {
  return track.slice(from).find((t) => !passed(status.get(t.partId)) && !exclude.has(t.partId));
}

/**
 * Bài hôm nay: với mỗi môn lấy phần đầu tiên chưa qua.
 * Môn nào con đang đi nhanh (hay bỏ qua vì làm được ngay) thì đưa sẵn 2 phần.
 */
export function todayPlan(sessions: Session[], records: LessonRecord[]): PlanItem[] {
  const tracks = buildTracks(sessions);
  const status = partStatus(sessions, records);
  const plan: PlanItem[] = [];
  for (const subject of SUBJECTS) {
    const track = tracks[subject];
    const count = paceOf(sessions, records, subject) === 'nhanh' ? 2 : 1;
    const taken = new Set<string>();
    for (let n = 0; n < count; n++) {
      const item = nextInTrack(track, status, 0, taken);
      if (!item) break;
      taken.add(item.partId);
      plan.push(planItem(item, track, status));
    }
  }
  return plan;
}

export function planItem(item: TrackItem, track: TrackItem[], status: Map<string, PartState>): PlanItem {
  const own = status.get(item.partId);
  if (own) {
    return { item, repeat: own.result === 'hoc-lai', attempts: own.attempts, last: { date: own.date, result: own.result, note: own.note, content: item.part.content, samePart: true } };
  }
  // Phần mới: cho mẹ xem lại nhận xét của phần đã chấm gần nhất trong cùng môn.
  let prev: { t: TrackItem; s: PartState } | undefined;
  for (const t of track) {
    const s = status.get(t.partId);
    if (s && (!prev || s.date > prev.s.date || (s.date === prev.s.date && s.order >= prev.s.order))) prev = { t, s };
  }
  return {
    item, repeat: false, attempts: 0,
    last: prev ? { date: prev.s.date, result: prev.s.result, note: prev.s.note, content: prev.t.part.content, samePart: false } : undefined,
  };
}

export interface ReviewPick extends ReviewItem {
  fromSessionId: string;
  fromTitle: string;
  reason: 'can-on' | 'on-cach-quang';
  note?: string;
}

/**
 * Chọn tối đa `max` mục ôn cho bài sắp học:
 * 1. Các mục đang "cần ôn", mục bị đánh dấu lâu nhất đứng trước (để không mục nào bị bỏ quên).
 * 2. Nếu không có mục cần ôn: thêm 1 mục ôn cách quãng từ lần ngồi học cách đây khoảng 5 lần.
 */
export function pickReviewItems(sessions: Session[], records: LessonRecord[], max = 3): ReviewPick[] {
  const status = partStatus(sessions, records);
  const picks: ReviewPick[] = [];
  const itemIndex = new Map<string, { item: ReviewItem; session: Session }>();
  for (const s of sessions) for (const item of s.reviewItems) itemIndex.set(item.id, { item, session: s });

  const needing = [...status.entries()].filter(([, st]) => st.result === 'can-on').sort((a, b) => a[1].order - b[1].order);
  for (const [itemId, st] of needing) {
    const found = itemIndex.get(itemId);
    if (!found) continue;
    picks.push({ ...found.item, fromSessionId: found.session.id, fromTitle: found.session.title, reason: 'can-on', note: st.note });
    if (picks.length >= max) return picks;
  }

  if (picks.length === 0) {
    const byId = new Map(sessions.map((s) => [s.id, s]));
    const done = sortRecords(records);
    const spaced = done[done.length - 5];
    const logs = spaced ? logsOf(spaced, byId).filter((l) => status.get(l.partId)?.result === 'tot') : [];
    const log = logs.length ? logs[done.length % logs.length] : undefined;
    const found = log ? itemIndex.get(log.partId) : undefined;
    if (found) picks.push({ ...found.item, fromSessionId: found.session.id, fromTitle: found.session.title, reason: 'on-cach-quang' });
  }
  return picks;
}

export interface SubjectProgress {
  done: number;
  total: number;
  /** Phần con đang ở (chưa qua) */
  current?: TrackItem;
  pace: Pace;
}

export interface Progress {
  /** Số nhiệm vụ đã qua (cả 3 môn) */
  done: number;
  total: number;
  percent: number;
  /** Tuần (trong kho giáo án) của phần Tập viết con đang học */
  currentWeek: number;
  needReview: number;
  /** Số nhiệm vụ đang phải học lại */
  relearn: number;
  /** Số lần ngồi học đã ghi */
  sittings: number;
  bySubject: Record<Subject, SubjectProgress>;
}

export function curriculumProgress(sessions: Session[], records: LessonRecord[]): Progress {
  const tracks = buildTracks(sessions);
  const status = partStatus(sessions, records);
  const bySubject = {} as Record<Subject, SubjectProgress>;
  let done = 0;
  let total = 0;
  for (const subject of SUBJECTS) {
    const track = tracks[subject];
    const d = track.filter((t) => passed(status.get(t.partId))).length;
    bySubject[subject] = { done: d, total: track.length, current: nextInTrack(track, status), pace: paceOf(sessions, records, subject) };
    done += d;
    total += track.length;
  }
  const states = [...status.values()];
  const focus = bySubject.viet.current ?? bySubject['tieng-viet'].current ?? bySubject.toan.current;
  return {
    done, total,
    percent: total ? Math.round((done / total) * 100) : 0,
    currentWeek: focus ? focus.session.week : sessions[sessions.length - 1]?.week ?? 1,
    needReview: states.filter((s) => s.result === 'can-on').length,
    relearn: states.filter((s) => s.result === 'hoc-lai').length,
    sittings: records.filter((r) => !r.deleted).length,
    bySubject,
  };
}

export const RESULT_LABEL: Record<PartResult, string> = { tot: 'Tốt', 'can-on': 'Cần ôn', 'hoc-lai': 'Chưa được' };

/** Gợi ý chung khi phải dạy lại một phần – mẹ đọc cùng ghi chú của chính mình. */
export const RELEARN_TIPS: Record<Subject, string> = {
  'tieng-viet': 'Dạy lại: giảm còn 2–3 âm/tiếng, đọc mẫu chậm cho con nhìn miệng mẹ, dùng thẻ và đồ vật thật; đúng 2 lần liền thì dừng.',
  toan: 'Dạy lại: quay về đồ vật thật (xe, nắp chai) để con cầm, đếm, tách; chỉ 2–3 câu, chưa cần viết phép tính.',
  viet: 'Dạy lại: viết thật to trên bàn, trên giấy trắng trước; tô nét chấm mờ nhiều hơn, tự viết chỉ 3–4 nét/chữ; chấm sẵn điểm đặt bút.',
};

export type { Rating };
