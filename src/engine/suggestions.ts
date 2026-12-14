// Bộ quy tắc sinh 3–5 gợi ý "việc nên làm hôm nay" cho mỗi bé.
// Nguồn: tuổi + mốc phát triển, tăng trưởng mới nhất, vấn đề đang theo dõi, sở thích,
// và việc đã làm/chưa làm mấy ngày trước (tránh lặp lại).
// Lưu ý: thần số học KHÔNG tham gia vào đây.
import type { Child, DayLog, DaySuggestion, Milestone, SpeechGame, SuggestionSource, SuggestionTemplate } from '../types';
import { dayNumber, diffDays } from '../lib/date';

export interface SuggestionInput {
  child: Child;
  date: string;
  ageMonths: number;
  /** Nhãn từ đánh giá tăng trưởng mới nhất (bmi-cao, chieu-cao-thap, on…) */
  growthTags: string[];
  pool: SuggestionTemplate[];
  /** Mốc của độ tuổi hiện tại mà bé chưa làm được */
  milestonesNotYet: Milestone[];
  /** Nhật ký các ngày trước của bé */
  history: DayLog[];
  /** Buổi học tiền tiểu học kế tiếp (bỏ trống nếu hôm nay không học ở nhà) */
  lesson?: { id: string; label: string };
  /** Bài tập tiếng Anh chưa làm */
  homework?: { id: string; text: string }[];
  /** Kho trò chơi luyện nói (cho bé đang theo dõi ngôn ngữ) */
  speechGames?: SpeechGame[];
}

export const MAX_SUGGESTIONS = 5;
export const MIN_SUGGESTIONS = 3;
/** Việc đã làm trong N ngày gần đây sẽ không gợi ý lại. */
export const AVOID_DONE_DAYS = 3;
/** Việc đã hiện (chưa làm) trong N ngày gần đây cũng tạm tránh. */
export const AVOID_SHOWN_DAYS = 2;

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isEligible(t: SuggestionTemplate, child: Child, ageMonths: number, growthTags: string[]): boolean {
  if (ageMonths < t.minMonths || ageMonths > t.maxMonths) return false;
  const r = t.requires;
  if (!r) return true;
  if (r.concern && !child.concernTags.includes(r.concern)) return false;
  if (r.interest && !child.interestTags.includes(r.interest)) return false;
  if (r.growth && !growthTags.includes(r.growth)) return false;
  return true;
}

interface Recent {
  done: Set<string>;
  shown: Set<string>;
  yesterdayUndone: DaySuggestion[];
}

export function recentActivity(history: DayLog[], date: string): Recent {
  const done = new Set<string>();
  const shown = new Set<string>();
  let yesterdayUndone: DaySuggestion[] = [];
  for (const log of history) {
    if (log.deleted) continue;
    const gap = diffDays(log.date, date);
    if (gap <= 0) continue;
    for (const s of log.suggestions) {
      if (s.done && gap <= AVOID_DONE_DAYS) done.add(s.id);
      if (!s.done && gap <= AVOID_SHOWN_DAYS) shown.add(s.id);
    }
    if (gap === 1) yesterdayUndone = log.suggestions.filter((s) => !s.done);
  }
  return { done, shown, yesterdayUndone };
}

function pick<T extends { id: string }>(candidates: T[], recent: Recent, seed: number, taken: Set<string>): T | undefined {
  const free = candidates.filter((c) => !taken.has(c.id));
  const tiers = [
    free.filter((c) => !recent.done.has(c.id) && !recent.shown.has(c.id)),
    free.filter((c) => !recent.done.has(c.id)),
    free,
  ];
  const tier = tiers.find((t) => t.length > 0);
  return tier ? tier[seed % tier.length] : undefined;
}

const ROTATING: SuggestionSource[] = ['van-de', 'so-thich', 'tang-truong', 'anh-em', 'chung'];

export function generateSuggestions(input: SuggestionInput): DaySuggestion[] {
  const { child, date, ageMonths, growthTags, pool, milestonesNotYet, history } = input;
  const seed = hashSeed(`${child.id}|${date}`);
  const recent = recentActivity(history, date);
  const taken = new Set<string>();
  const out: DaySuggestion[] = [];
  const add = (s: DaySuggestion) => {
    if (out.length >= MAX_SUGGESTIONS || taken.has(s.id)) return;
    taken.add(s.id);
    out.push(s);
  };

  // 1. Việc gắn với vấn đề đang theo dõi, có nội dung cụ thể trong ngày.
  if (input.lesson) {
    add({ id: `bai-hoc:${input.lesson.id}`, text: input.lesson.label, source: 'bai-hoc', done: false, link: `#/hoc/buoi/${input.lesson.id}` });
  }
  if (input.homework?.length) {
    const hw = input.homework[0];
    add({ id: `bt-ta:${hw.id}`, text: `Làm bài tập tiếng Anh: ${hw.text}`, source: 'bai-hoc', done: false, link: '#/hoc/tieng-anh' });
  }
  if (input.speechGames?.length && child.concernTags.includes('noi-chua-ro')) {
    const games = input.speechGames.map((g) => ({ ...g, id: `luyen-noi:${g.id}` }));
    const g = pick(games, recent, seed, taken);
    if (g) add({ id: g.id, text: `Trò chơi luyện nói (${g.minutes} phút): ${g.name}`, source: 'van-de', done: false, link: `#/phat-trien/ngon-ngu/${child.id}` });
  }

  // 2. Việc hôm qua chưa làm: mang sang tối đa 1 việc (không tính bài học).
  const carry = recent.yesterdayUndone.find(
    (s) => !s.carried && s.source !== 'bai-hoc' && !s.id.startsWith('luyen-noi:') && !taken.has(s.id),
  );
  if (carry) add({ ...carry, done: false, carried: true });

  // 3. Một việc theo mốc phát triển bé chưa làm được.
  const milestoneCandidates = milestonesNotYet.map((m) => ({ ...m, id: `moc:${m.id}` }));
  const m = pick(milestoneCandidates, recent, seed >>> 3, taken);
  if (m) add({ id: m.id, text: `${m.tip} (mốc: ${m.text.charAt(0).toLowerCase()}${m.text.slice(1)})`, source: 'moc', done: false, link: `#/phat-trien/moc/${child.id}` });

  // 4. Các nguồn còn lại xoay vòng theo ngày để hôm nào cũng đổi món.
  const eligible = pool.filter((t) => isEligible(t, child, ageMonths, growthTags));
  const offset = dayNumber(date) % ROTATING.length;
  const order = ROTATING.map((_, i) => ROTATING[(i + offset) % ROTATING.length]);
  // Khi tăng trưởng cần chú ý, luôn ưu tiên gợi ý tăng trưởng lên đầu.
  if (!growthTags.includes('on') && growthTags.length > 0) {
    order.splice(order.indexOf('tang-truong'), 1);
    order.unshift('tang-truong');
  }
  let round = 0;
  while (out.length < MAX_SUGGESTIONS && round < 2) {
    for (const source of order) {
      if (out.length >= MAX_SUGGESTIONS) break;
      const t = pick(eligible.filter((e) => e.source === source), recent, (seed >>> (round + 1)) + round, taken);
      if (t) add({ id: t.id, text: t.text, source: t.source, done: false });
    }
    round++;
  }
  return out;
}

export const SOURCE_LABEL: Record<SuggestionSource, string> = {
  'bai-hoc': 'Học tập',
  'van-de': 'Đang theo dõi',
  moc: 'Mốc phát triển',
  'so-thich': 'Sở thích',
  'tang-truong': 'Tăng trưởng',
  'anh-em': 'Anh em',
  chung: 'Nếp sinh hoạt',
};
