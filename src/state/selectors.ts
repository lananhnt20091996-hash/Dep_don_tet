// Các phép tính ghép dữ liệu đã lưu với bộ quy tắc (engine) và nội dung (data).
import type { Child, DayLog, DaySuggestion, ScheduleBlock } from '../types';
import type { AppData } from './store';
import {
  milestoneBandFor, milestones, numerology, scheduleBands, sessions, speechGames, suggestionPool, whoTables,
} from '../data';
import { calcAge } from '../engine/age';
import { assessGrowth, type GrowthAssessment } from '../engine/who';
import { bandForAge, buildDaySchedule, defaultBlocks, defaultSchoolBlocks, isSchoolDay, type ScheduleBand } from '../engine/schedule';
import { generateSuggestions, hashSeed } from '../engine/suggestions';
import { todayPlan, type PlanItem } from '../engine/review';
import { lifePathNumber, pickCheer } from '../engine/numerology';
import { addDays, weekday } from '../lib/date';

export function growthOf(data: AppData, child: Child): GrowthAssessment | null {
  return assessGrowth(whoTables, child.birthDate, data.measurements.filter((m) => m.childId === child.id));
}

export function bandOf(child: Child, date: string): ScheduleBand {
  return bandForAge(scheduleBands, calcAge(child.birthDate, date).totalMonths);
}

export type DayKind = 'di-hoc' | 'o-nha';

/** Hôm đó là ngày đi học hay ngày ở nhà (cuối tuần, đang nghỉ dài ngày). */
export function dayKind(data: AppData, child: Child, date: string): DayKind {
  const saved = data.schedules.find((s) => s.childId === child.id);
  return isSchoolDay(weekday(date), saved?.schoolDays, saved?.schoolOff) ? 'di-hoc' : 'o-nha';
}

/** Lịch nền của một loại ngày: lịch mẹ đã sửa, chưa có thì lấy khung mặc định theo tuổi. */
export function blocksFor(data: AppData, child: Child, kind: DayKind, date: string): ScheduleBlock[] {
  const saved = data.schedules.find((s) => s.childId === child.id);
  if (kind === 'di-hoc') return saved?.schoolBlocks ?? defaultSchoolBlocks(bandOf(child, date));
  return saved?.blocks ?? defaultBlocks(bandOf(child, date));
}

export function baseBlocks(data: AppData, child: Child, date: string): ScheduleBlock[] {
  return blocksFor(data, child, dayKind(data, child, date), date);
}

/** Lịch đầy đủ của 7 ngày tới, xếp theo thứ (0 = Chủ nhật … 6 = Thứ bảy). */
export function weekBlocks(data: AppData, child: Child, from: string): ScheduleBlock[][] {
  const out: ScheduleBlock[][] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i);
    out[weekday(d)] = dayBlocks(data, child, d);
  }
  return out;
}

export function dayBlocks(data: AppData, child: Child, date: string): ScheduleBlock[] {
  const classes = data.englishClasses.filter((c) => c.childId === child.id);
  return buildDaySchedule(baseBlocks(data, child, date), classes, weekday(date));
}

export function hasEnglishOn(data: AppData, child: Child, date: string): boolean {
  return data.englishClasses.some((c) => c.childId === child.id && c.weekday === weekday(date));
}

export function notYetMilestones(data: AppData, child: Child, date: string) {
  const age = calcAge(child.birthDate, date).totalMonths;
  const band = milestoneBandFor(age);
  const done = new Set(
    data.milestones.filter((m) => m.childId === child.id && m.status === 'da-lam-duoc').map((m) => m.milestoneId),
  );
  return milestones.filter((m) => m.band === band.id && !done.has(m.id));
}

const SHORT_SUBJECT = { 'tieng-viet': 'Tiếng Việt', toan: 'Toán', viet: 'Viết' } as const;
function lessonLabel(plan: PlanItem[]): string {
  const minutes = plan.reduce((sum, p) => sum + p.item.part.minutes, 0) + 5;
  const parts = plan.map((p) => `${SHORT_SUBJECT[p.item.subject]} – ${p.item.part.content}${p.repeat ? ' (học lại)' : ''}`);
  return `Học bài hôm nay (khoảng ${minutes} phút): ${parts.join(' · ')}`;
}

export function suggestionsFor(data: AppData, child: Child, date: string): DaySuggestion[] {
  const age = calcAge(child.birthDate, date).totalMonths;
  const growth = growthOf(data, child);
  const preschool = child.concernTags.includes('vao-lop-1');
  const lessonRecords = data.lessons.filter((l) => l.childId === child.id);
  // Bài hôm nay soạn theo kết quả từng nhiệm vụ của các lần học trước (xem engine/review.ts).
  const plan = preschool && !hasEnglishOn(data, child, date) ? todayPlan(sessions, lessonRecords) : [];
  const homework = data.englishHomework
    .filter((h) => h.childId === child.id && !h.done)
    .sort((a, b) => (a.due ?? a.date).localeCompare(b.due ?? b.date));
  return generateSuggestions({
    child,
    date,
    ageMonths: age,
    growthTags: growth?.tags ?? ['on'],
    pool: suggestionPool,
    milestonesNotYet: notYetMilestones(data, child, date),
    history: data.days.filter((d) => d.childId === child.id),
    lesson: plan.length ? { id: date, label: lessonLabel(plan) } : undefined,
    homework: homework.map((h) => ({ id: h.id, text: h.text })),
    speechGames,
  });
}

/** Lời động viên trong ngày – nơi duy nhất dùng thần số học (cho vui). */
export function cheerFor(child: Child, date: string): string | undefined {
  const info = numerology.so[String(lifePathNumber(child.birthDate))];
  return info ? pickCheer(info.dongVien, hashSeed(`${child.id}|${date}`)) : undefined;
}

export function dayLogId(childId: string, date: string): string {
  return `${childId}_${date}`;
}

export function findDayLog(data: AppData, childId: string, date: string): DayLog | undefined {
  return data.days.find((d) => d.id === dayLogId(childId, date));
}

export function newDayLog(data: AppData, child: Child, date: string): Omit<DayLog, 'updatedAt'> {
  return {
    id: dayLogId(child.id, date),
    childId: child.id,
    date,
    suggestions: suggestionsFor(data, child, date),
    doneBlocks: [],
    note: {},
    cheer: cheerFor(child, date),
  };
}
