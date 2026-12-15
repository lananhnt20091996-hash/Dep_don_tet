// Lịch hằng ngày: chọn khung giờ mặc định theo tuổi, ghép buổi tiếng Anh, tính tổng ngủ/vận động/màn hình.
import type { BlockType, EnglishClass, Schedule, ScheduleBlock } from '../types';
import { minutesToTime, timeToMinutes } from '../lib/date';

export interface ScheduleBand {
  id: string;
  label: string;
  minMonths: number;
  maxMonths: number;
  sleepHours: [number, number];
  activityMinutes: number;
  activityNote: string;
  screenMaxMinutes: number;
  /** Khung giờ ngày ở nhà (cuối tuần, nghỉ lễ). */
  blocks: TemplateBlock[];
  /** Khung giờ ngày đi học. */
  schoolBlocks?: TemplateBlock[];
}

type TemplateBlock = Omit<ScheduleBlock, 'id'>;

/** Mặc định đi học từ thứ 2 đến thứ 6. */
export const DEFAULT_SCHOOL_DAYS = [1, 2, 3, 4, 5];

export function bandForAge(bands: ScheduleBand[], ageMonths: number): ScheduleBand {
  const found = bands.find((b) => ageMonths >= b.minMonths && ageMonths <= b.maxMonths);
  if (found) return found;
  return ageMonths < bands[0].minMonths ? bands[0] : bands[bands.length - 1];
}

export function defaultBlocks(band: ScheduleBand): ScheduleBlock[] {
  return band.blocks.map((b, i) => ({ ...b, id: `${band.id}-${i + 1}` }));
}

/** Khung giờ mặc định cho ngày đi học (chưa có thì dùng tạm khung ngày ở nhà). */
export function defaultSchoolBlocks(band: ScheduleBand): ScheduleBlock[] {
  if (!band.schoolBlocks) return defaultBlocks(band);
  return band.schoolBlocks.map((b, i) => ({ ...b, id: `${band.id}-t${i + 1}` }));
}

/** Đời hiện tại của khung giờ mặc định. Tăng số này khi sửa khung và cần nâng lịch mẹ đã lưu. */
export const SCHEDULE_TEMPLATE_VERSION = 2;

const LEAVE_LABEL = 'Ra khỏi nhà đi học (ăn sáng ở trường)';

/**
 * Nâng lịch đã lưu lên đời khung giờ mới mà không đụng tới những gì mẹ đã tự sửa.
 * Đời 2: hai bé ăn sáng ở trường và ra khỏi nhà lúc 7:30 → ngày đi học bỏ bữa sáng ở nhà
 * (chỉ bỏ mục mặc định còn nguyên), thêm mục "Ra khỏi nhà" 7:30, ghi rõ ăn sáng ở trường.
 * Trả về null nếu lịch không cần đổi.
 */
export function migrateSchedule<T extends Pick<Schedule, 'schoolBlocks' | 'templateVersion'>>(schedule: T): T | null {
  if ((schedule.templateVersion ?? 1) >= SCHEDULE_TEMPLATE_VERSION) return null;
  let school = schedule.schoolBlocks;
  if (school) {
    const firstSchool = Math.min(...school.filter((b) => b.type === 'truong').map((b) => timeToMinutes(b.time)), 24 * 60);
    school = school
      .filter((b) => !(b.type === 'an-chinh' && b.label === 'Bữa sáng' && timeToMinutes(b.time) < firstSchool))
      .map((b) =>
        b.type === 'truong' && /\(ăn trưa, (ngủ|nghỉ) trưa, học và chơi ở lớp\)$/.test(b.label)
          ? { ...b, label: b.label.replace('(ăn trưa,', '(ăn sáng, ăn trưa,') }
          : b,
      );
    if (firstSchool < 24 * 60 && !school.some((b) => b.id === 'ra-khoi-nha' || b.label === LEAVE_LABEL)) {
      school.push({ id: 'ra-khoi-nha', time: '07:30', minutes: 30, type: 'khac', label: LEAVE_LABEL });
    }
    school = sortBlocks(school);
  }
  return { ...schedule, schoolBlocks: school, templateVersion: SCHEDULE_TEMPLATE_VERSION };
}

/** Hôm đó bé có đi học không. */
export function isSchoolDay(weekdayIndex: number, schoolDays: number[] = DEFAULT_SCHOOL_DAYS, schoolOff = false): boolean {
  return !schoolOff && schoolDays.includes(weekdayIndex);
}

export function sortBlocks<T extends { time: string }>(blocks: T[]): T[] {
  return [...blocks].sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
}

/** Các loại khối sẽ nhường chỗ nếu trùng giờ với buổi tiếng Anh ở trung tâm. */
const FLEXIBLE: BlockType[] = ['hoc', 'choi', 'van-dong', 'man-hinh', 'an-phu', 'khac'];

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** Sau buổi tiếng Anh buổi tối, dành chừng này phút về nhà – vệ sinh rồi mới đi ngủ. */
export const AFTER_CLASS_MINUTES = 30;

/**
 * Lịch của một ngày cụ thể: lịch nền + buổi tiếng Anh (nếu hôm đó có).
 * Ngày có tiếng Anh ở trung tâm thì bỏ giờ học ở nhà, và bỏ các khối linh hoạt trùng giờ.
 * Buổi học kết thúc sát hoặc sau giờ ngủ thường ngày thì bỏ giờ đọc truyện trùng giờ
 * và lùi giờ đi ngủ đến sau khi tan học 30 phút.
 */
export function buildDaySchedule(base: ScheduleBlock[], classes: EnglishClass[], weekdayIndex: number): ScheduleBlock[] {
  const todays = classes.filter((c) => !c.deleted && c.weekday === weekdayIndex);
  if (todays.length === 0) return sortBlocks(base);
  let blocks = base.filter((b) => b.type !== 'hoc' || !isHomeLesson(b));
  for (const c of todays) {
    const s = timeToMinutes(c.start);
    const e = Math.max(timeToMinutes(c.end), s + 15);
    const bed = blocks.find((b) => b.type === 'di-ngu');
    const late = !!bed && timeToMinutes(bed.time) > s && timeToMinutes(bed.time) < e + AFTER_CLASS_MINUTES;
    blocks = blocks.filter((b) => {
      if (!FLEXIBLE.includes(b.type) && !(late && b.type === 'doc-truyen')) return true;
      const bs = timeToMinutes(b.time);
      return !overlaps(bs, bs + Math.max(b.minutes, 1), s, e);
    });
    if (late && bed) {
      blocks = blocks.map((b) =>
        b.id === bed.id ? { ...b, time: minutesToTime(e + AFTER_CLASS_MINUTES), label: 'Đi ngủ (muộn hơn vì có buổi tiếng Anh)' } : b,
      );
      blocks.push({ id: `ta-ve-${c.id}`, time: minutesToTime(e), minutes: AFTER_CLASS_MINUTES, type: 'khac', label: 'Về nhà, vệ sinh, chuẩn bị đi ngủ' });
    }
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
  /** true nếu tổng có cộng số phút ước tính ở trường */
  estimated: boolean;
}

export function scheduleTotals(blocks: ScheduleBlock[]): ScheduleTotals {
  const wake = blocks.find((b) => b.type === 'thuc-day');
  const bed = blocks.find((b) => b.type === 'di-ngu');
  let night = 0;
  if (wake && bed) {
    night = (timeToMinutes(wake.time) - timeToMinutes(bed.time) + 1440) % 1440;
  }
  const sum = (t: BlockType) => blocks.filter((b) => b.type === t).reduce((s, b) => s + b.minutes, 0);
  const school = blocks.filter((b) => b.type === 'truong');
  const schoolNap = school.reduce((s, b) => s + (b.napMinutes ?? 0), 0);
  const schoolActive = school.reduce((s, b) => s + (b.activeMinutes ?? 0), 0);
  return {
    sleepMinutes: night + sum('ngu-trua') + schoolNap,
    activeMinutes: sum('van-dong') + schoolActive,
    screenMinutes: sum('man-hinh'),
    estimated: school.length > 0,
  };
}

export interface ScheduleCheck {
  ok: boolean;
  text: string;
}

export function checkSchedule(band: ScheduleBand, totals: ScheduleTotals): { sleep: ScheduleCheck; active: ScheduleCheck; screen: ScheduleCheck } {
  const h = totals.sleepMinutes / 60;
  const [lo, hi] = band.sleepHours;
  const fmt = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');
  const est = totals.estimated ? ', có tính phần ước tính ở trường' : '';
  return {
    sleep: {
      ok: h >= lo && h <= hi,
      text: `Ngủ ${fmt(h)} giờ/ngày (mục tiêu ${lo}–${hi} giờ${est})`,
    },
    active: {
      ok: totals.activeMinutes >= band.activityMinutes,
      text: `Vận động ${totals.activeMinutes} phút (mục tiêu từ ${band.activityMinutes} phút${est})`,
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
