// Lịch hằng ngày: chọn khung giờ mặc định theo tuổi, ghép buổi tiếng Anh, tính tổng ngủ/vận động/màn hình.
import type { BlockType, EnglishClass, ScheduleBlock } from '../types';
import { timeToMinutes } from '../lib/date';

export interface ScheduleBand {
  id: string;
  label: string;
  minMonths: number;
  maxMonths: number;
  sleepHours: [number, number];
  activityMinutes: number;
  activityNote: string;
  screenMaxMinutes: number;
  blocks: { time: string; minutes: number; type: BlockType; label: string }[];
}

export function bandForAge(bands: ScheduleBand[], ageMonths: number): ScheduleBand {
  const found = bands.find((b) => ageMonths >= b.minMonths && ageMonths <= b.maxMonths);
  if (found) return found;
  return ageMonths < bands[0].minMonths ? bands[0] : bands[bands.length - 1];
}

export function defaultBlocks(band: ScheduleBand): ScheduleBlock[] {
  return band.blocks.map((b, i) => ({ ...b, id: `${band.id}-${i + 1}` }));
}

export function sortBlocks<T extends { time: string }>(blocks: T[]): T[] {
  return [...blocks].sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
}

/** Các loại khối sẽ nhường chỗ nếu trùng giờ với buổi tiếng Anh ở trung tâm. */
const FLEXIBLE: BlockType[] = ['hoc', 'choi', 'van-dong', 'man-hinh', 'an-phu', 'khac'];

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Lịch của một ngày cụ thể: lịch nền + buổi tiếng Anh (nếu hôm đó có).
 * Ngày có tiếng Anh ở trung tâm thì bỏ giờ học ở nhà, và bỏ các khối linh hoạt trùng giờ.
 */
export function buildDaySchedule(base: ScheduleBlock[], classes: EnglishClass[], weekdayIndex: number): ScheduleBlock[] {
  const todays = classes.filter((c) => !c.deleted && c.weekday === weekdayIndex);
  if (todays.length === 0) return sortBlocks(base);
  let blocks = base.filter((b) => b.type !== 'hoc' || !isHomeLesson(b));
  for (const c of todays) {
    const s = timeToMinutes(c.start);
    const e = Math.max(timeToMinutes(c.end), s + 15);
    blocks = blocks.filter((b) => {
      if (!FLEXIBLE.includes(b.type)) return true;
      const bs = timeToMinutes(b.time);
      return !overlaps(bs, bs + Math.max(b.minutes, 1), s, e);
    });
    blocks.push({
      id: `ta-${c.id}`,
      time: c.start,
      minutes: e - s,
      type: 'tieng-anh',
      label: c.place ? `Học tiếng Anh ở ${c.place}` : 'Học tiếng Anh ở trung tâm',
    });
  }
  return sortBlocks(blocks);
}

function isHomeLesson(b: ScheduleBlock): boolean {
  return b.type === 'hoc';
}

export interface ScheduleTotals {
  /** Tổng phút ngủ (đêm + trưa) */
  sleepMinutes: number;
  activeMinutes: number;
  screenMinutes: number;
}

export function scheduleTotals(blocks: ScheduleBlock[]): ScheduleTotals {
  const wake = blocks.find((b) => b.type === 'thuc-day');
  const bed = blocks.find((b) => b.type === 'di-ngu');
  let night = 0;
  if (wake && bed) {
    night = (timeToMinutes(wake.time) - timeToMinutes(bed.time) + 1440) % 1440;
  }
  const sum = (t: BlockType) => blocks.filter((b) => b.type === t).reduce((s, b) => s + b.minutes, 0);
  return { sleepMinutes: night + sum('ngu-trua'), activeMinutes: sum('van-dong'), screenMinutes: sum('man-hinh') };
}

export interface ScheduleCheck {
  ok: boolean;
  text: string;
}

export function checkSchedule(band: ScheduleBand, totals: ScheduleTotals): { sleep: ScheduleCheck; active: ScheduleCheck; screen: ScheduleCheck } {
  const h = totals.sleepMinutes / 60;
  const [lo, hi] = band.sleepHours;
  const fmt = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');
  return {
    sleep: {
      ok: h >= lo && h <= hi,
      text: `Ngủ ${fmt(h)} giờ/ngày (mục tiêu ${lo}–${hi} giờ)`,
    },
    active: {
      ok: totals.activeMinutes >= band.activityMinutes,
      text: `Vận động ${totals.activeMinutes} phút (mục tiêu từ ${band.activityMinutes} phút)`,
    },
    screen: {
      ok: totals.screenMinutes < band.screenMaxMinutes,
      text: `Màn hình ${totals.screenMinutes} phút (dưới ${band.screenMaxMinutes} phút)`,
    },
  };
}

/** Khối đang diễn ra và khối kế tiếp tại thời điểm `nowMin` (phút trong ngày). */
export function currentAndNext(blocks: ScheduleBlock[], nowMin: number): { current?: ScheduleBlock; next?: ScheduleBlock } {
  const sorted = sortBlocks(blocks);
  let current: ScheduleBlock | undefined;
  let next: ScheduleBlock | undefined;
  for (const b of sorted) {
    const s = timeToMinutes(b.time);
    if (s <= nowMin) current = b;
    else if (!next) next = b;
  }
  return { current, next };
}
