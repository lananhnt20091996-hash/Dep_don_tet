// Tổng hợp báo cáo tuần cho từng bé.
import type { DayLog, HealthEntry, LessonRecord, Session } from '../types';
import { addDays } from '../lib/date';
import type { ScheduleBand } from './schedule';
import { reviewStatus } from './review';

export interface WeeklyReportInput {
  childId: string;
  weekStart: string; // thứ hai
  logs: DayLog[];
  lessons: LessonRecord[];
  sessions: Session[];
  health: HealthEntry[];
  band: ScheduleBand;
  /** Các ghi chú thêm do nơi gọi tính sẵn (tăng trưởng, ngôn ngữ, khám định kỳ…) */
  extraAttention?: string[];
}

export interface WeeklyReport {
  childId: string;
  weekStart: string;
  weekEnd: string;
  daysLogged: number;
  tasks: { done: number; total: number; doneList: string[] };
  lessons: { count: number; titles: string[]; needReview: string[] };
  sleep: { avgHours: number | null; days: number; target: [number, number] };
  active: { avgMinutes: number | null; days: number; target: number };
  screen: { avgMinutes: number | null; days: number; max: number };
  eat: Record<string, number>;
  mood: Record<string, number>;
  notes: { date: string; memo: string }[];
  health: HealthEntry[];
  attention: string[];
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10;
}

export function buildWeeklyReport(input: WeeklyReportInput): WeeklyReport {
  const { childId, weekStart, band } = input;
  const weekEnd = addDays(weekStart, 6);
  const inWeek = (d: string) => d >= weekStart && d <= weekEnd;
  const logs = input.logs.filter((l) => !l.deleted && l.childId === childId && inWeek(l.date)).sort((a, b) => a.date.localeCompare(b.date));

  const all = logs.flatMap((l) => l.suggestions);
  const doneList = [...new Set(all.filter((s) => s.done).map((s) => s.text))];

  const weekLessons = input.lessons.filter((r) => !r.deleted && r.childId === childId && inWeek(r.date));
  const byId = new Map(input.sessions.map((s) => [s.id, s]));
  const status = reviewStatus(input.sessions, input.lessons.filter((r) => r.childId === childId));
  const needReview: string[] = [];
  for (const s of input.sessions) {
    for (const item of s.reviewItems) {
      if (status.get(item.id)?.rating === 'can-on') needReview.push(item.text);
    }
  }

  const sleepVals = logs.map((l) => l.note.sleepHours).filter((v): v is number => typeof v === 'number');
  const activeVals = logs.map((l) => l.note.activeMinutes).filter((v): v is number => typeof v === 'number');
  const screenVals = logs.map((l) => l.note.screenMinutes).filter((v): v is number => typeof v === 'number');
  const count = (key: 'eat' | 'mood') => {
    const out: Record<string, number> = {};
    for (const l of logs) {
      const v = l.note[key];
      if (v) out[v] = (out[v] ?? 0) + 1;
    }
    return out;
  };

  const sleepAvg = avg(sleepVals);
  const activeAvg = avg(activeVals);
  const screenAvg = avg(screenVals);
  const health = input.health.filter((h) => !h.deleted && h.childId === childId && inWeek(h.date));

  const attention: string[] = [];
  if (sleepAvg !== null && sleepAvg < band.sleepHours[0]) {
    attention.push(`Ngủ trung bình ${String(sleepAvg).replace('.', ',')} giờ/ngày, thấp hơn mục tiêu ${band.sleepHours[0]}–${band.sleepHours[1]} giờ: cho con đi ngủ sớm hơn 15–30 phút.`);
  }
  if (activeAvg !== null && activeAvg < band.activityMinutes) {
    attention.push(`Vận động trung bình ${Math.round(activeAvg)} phút/ngày, chưa đạt ${band.activityMinutes} phút: thêm giờ chơi ngoài trời.`);
  }
  if (screenAvg !== null && screenAvg >= band.screenMaxMinutes) {
    attention.push(`Màn hình trung bình ${Math.round(screenAvg)} phút/ngày: nên giữ dưới ${band.screenMaxMinutes} phút.`);
  }
  if (needReview.length > 0) {
    attention.push(`Có ${needReview.length} nội dung học cần ôn lại – app đã tự đưa vào buổi học tới.`);
  }
  const moods = count('mood');
  if ((moods['cau'] ?? 0) >= 3) attention.push('Con cáu gắt từ 3 ngày trong tuần: xem lại giấc ngủ và dành thêm thời gian riêng với con.');
  const eats = count('eat');
  if ((eats['kem'] ?? 0) >= 3) attention.push('Con ăn kém từ 3 ngày trong tuần: theo dõi thêm, nếu kéo dài nên hỏi bác sĩ.');
  if (health.length > 0) attention.push(`Trong tuần có ${health.length} ghi nhận sức khỏe – theo dõi tiếp cho đến khi con khỏe hẳn.`);
  if (logs.length < 4) attention.push('Tuần này ghi chú chưa đủ 4 ngày nên số trung bình chỉ mang tính tham khảo.');
  attention.push(...(input.extraAttention ?? []));

  return {
    childId,
    weekStart,
    weekEnd,
    daysLogged: logs.length,
    tasks: { done: all.filter((s) => s.done).length, total: all.length, doneList },
    lessons: {
      count: weekLessons.length,
      titles: weekLessons.map((r) => byId.get(r.sessionId)?.title ?? r.sessionId),
      needReview,
    },
    sleep: { avgHours: sleepAvg, days: sleepVals.length, target: band.sleepHours },
    active: { avgMinutes: activeAvg, days: activeVals.length, target: band.activityMinutes },
    screen: { avgMinutes: screenAvg, days: screenVals.length, max: band.screenMaxMinutes },
    eat: eats,
    mood: moods,
    notes: logs.filter((l) => l.note.memo?.trim()).map((l) => ({ date: l.date, memo: l.note.memo!.trim() })),
    health,
    attention,
  };
}
