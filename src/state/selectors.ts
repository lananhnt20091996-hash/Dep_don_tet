// Các phép tính ghép dữ liệu đã lưu với bộ quy tắc (engine) và nội dung (data).
import type { Child, DayLog, DaySuggestion, ScheduleBlock } from '../types';
import type { AppData } from './store';
import {
  milestoneBandFor, milestones, numerology, scheduleBands, sessions, speechGames, suggestionPool, whoTables,
} from '../data';
import { calcAge } from '../engine/age';
import { assessGrowth, type GrowthAssessment } from '../engine/who';
import { bandForAge, buildDaySchedule, defaultBlocks, type ScheduleBand } from '../engine/schedule';
import { generateSuggestions, hashSeed } from '../engine/suggestions';
import { nextSession } from '../engine/review';
import { lifePathNumber, pickCheer } from '../engine/numerology';
import { weekday } from '../lib/date';

export function growthOf(data: AppData, child: Child): GrowthAssessment | null {
  return assessGrowth(whoTables, child.birthDate, data.measurements.filter((m) => m.childId === child.id));
}

export function bandOf(child: Child, date: string): ScheduleBand {
  return bandForAge(scheduleBands, calcAge(child.birthDate, date).totalMonths);
}

export function baseBlocks(data: AppData, child: Child, date: string): ScheduleBlock[] {
  const saved = data.schedules.find((s) => s.childId === child.id);
  return saved?.blocks ?? defaultBlocks(bandOf(child, date));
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

export function suggestionsFor(data: AppData, child: Child, date: string): DaySuggestion[] {
  const age = calcAge(child.birthDate, date).totalMonths;
  const growth = growthOf(data, child);
  const preschool = child.concernTags.includes('vao-lop-1');
  const lessonRecords = data.lessons.filter((l) => l.childId === child.id);
  const next = preschool && !hasEnglishOn(data, child, date) ? nextSession(sessions, lessonRecords) : undefined;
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
    lesson: next
      ? { id: next.id, label: `Học buổi ${sessions.indexOf(next) + 1}/${sessions.length} (${next.minutes} phút): ${next.title}` }
      : undefined,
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
