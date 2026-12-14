// Chuẩn tăng trưởng WHO cho bé trai: tra bảng LMS, tính z-score, phân vùng và diễn giải.
import type { Measurement } from '../types';
import { calcAge } from './age';
import { diffDays } from '../lib/date';

export type Indicator = 'chieuCao' | 'canNang' | 'bmi';
/** [tháng tuổi, L, M, S] */
export type LmsRow = [number, number, number, number];
export interface Lms { L: number; M: number; S: number }
export type WhoTables = Record<Indicator, LmsRow[]>;

/** Tra LMS tại tháng tuổi (thập phân), nội suy tuyến tính giữa hai tháng. null nếu ngoài bảng. */
export function lmsAt(rows: LmsRow[], ageMonths: number): Lms | null {
  if (rows.length === 0) return null;
  const first = rows[0][0];
  const last = rows[rows.length - 1][0];
  if (ageMonths < first || ageMonths > last) return null;
  const lo = Math.min(Math.floor(ageMonths) - first, rows.length - 1);
  const hi = Math.min(lo + 1, rows.length - 1);
  const a = rows[lo];
  const b = rows[hi];
  const t = hi === lo ? 0 : (ageMonths - a[0]) / (b[0] - a[0]);
  return { L: a[1] + (b[1] - a[1]) * t, M: a[2] + (b[2] - a[2]) * t, S: a[3] + (b[3] - a[3]) * t };
}

/** Giá trị đo tương ứng với một z-score (dùng để vẽ đường −2SD, trung vị, +2SD). */
export function valueAtZ({ L, M, S }: Lms, z: number): number {
  if (Math.abs(L) < 1e-8) return M * Math.exp(S * z);
  return M * Math.pow(1 + L * S * z, 1 / L);
}

/**
 * z-score theo công thức LMS của WHO. Với cân nặng và BMI, phần ngoài ±3SD
 * được hiệu chỉnh tuyến tính đúng như hướng dẫn của WHO.
 */
export function zScore(value: number, lms: Lms, indicator: Indicator): number {
  const { L, M, S } = lms;
  const z = Math.abs(L) < 1e-8 ? Math.log(value / M) / S : (Math.pow(value / M, L) - 1) / (L * S);
  if (indicator === 'chieuCao') return z;
  if (z > 3) {
    const sd3 = valueAtZ(lms, 3);
    const sd23 = sd3 - valueAtZ(lms, 2);
    return 3 + (value - sd3) / sd23;
  }
  if (z < -3) {
    const sd3 = valueAtZ(lms, -3);
    const sd23 = valueAtZ(lms, -2) - sd3;
    return -3 + (value - sd3) / sd23;
  }
  return z;
}

export type Zone = 'duoi-2sd' | 'hoi-thap' | 'binh-thuong' | 'hoi-cao' | 'tren-2sd';

/** Phân vùng theo z-score: ngoài ±2SD là vùng cần hỏi bác sĩ. */
export function classifyZ(z: number): Zone {
  if (z < -2) return 'duoi-2sd';
  if (z < -1) return 'hoi-thap';
  if (z <= 1) return 'binh-thuong';
  if (z <= 2) return 'hoi-cao';
  return 'tren-2sd';
}

export type Advice = 'binh-thuong' | 'theo-doi' | 'hoi-bac-si';

export interface IndicatorResult {
  indicator: Indicator;
  value: number;
  z: number;
  zone: Zone;
  advice: Advice;
  /** Câu diễn giải đơn giản cho mẹ */
  text: string;
  /** Tụt kênh tăng trưởng so với lần đo trước */
  droppedChannel: boolean;
}

export interface GrowthAssessment {
  date: string;
  ageMonths: number;
  results: IndicatorResult[];
  advice: Advice;
  /** Nhãn cho bộ gợi ý: bmi-cao | bmi-thap | chieu-cao-thap | can-nang-thap | on */
  tags: string[];
}

export const INDICATOR_NAMES: Record<Indicator, string> = {
  chieuCao: 'Chiều cao',
  canNang: 'Cân nặng',
  bmi: 'BMI',
};

const LOW_WORD: Record<Indicator, string> = { chieuCao: 'thấp', canNang: 'nhẹ', bmi: 'thấp' };
const HIGH_WORD: Record<Indicator, string> = { chieuCao: 'cao', canNang: 'nặng', bmi: 'cao' };

export function describeZone(indicator: Indicator, zone: Zone): string {
  const name = INDICATOR_NAMES[indicator];
  switch (zone) {
    case 'binh-thuong':
      return `${name}: trong khoảng bình thường.`;
    case 'hoi-thap':
      return `${name}: hơi ${LOW_WORD[indicator]} hơn trung bình, vẫn trong khoảng bình thường.`;
    case 'hoi-cao':
      return `${name}: hơi ${HIGH_WORD[indicator]} hơn trung bình, vẫn trong khoảng bình thường.`;
    case 'duoi-2sd':
      return `${name}: ${LOW_WORD[indicator]} hơn mức −2SD của WHO – nên hỏi bác sĩ.`;
    case 'tren-2sd':
      return `${name}: ${HIGH_WORD[indicator]} hơn mức +2SD của WHO – nên hỏi bác sĩ.`;
  }
}

export function bmiOf(heightCm: number, weightKg: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

/** Mức giảm z-score được coi là "tụt kênh" (khoảng một kênh lớn trên biểu đồ). */
export const CHANNEL_DROP_Z = 1;
/** Hai lần đo phải cách nhau ít nhất chừng này ngày mới xét tụt kênh. */
export const CHANNEL_MIN_DAYS = 60;

function valueOf(m: Measurement, indicator: Indicator): number | null {
  if (indicator === 'chieuCao') return m.heightCm ?? null;
  if (indicator === 'canNang') return m.weightKg ?? null;
  if (m.heightCm && m.weightKg) return bmiOf(m.heightCm, m.weightKg);
  return null;
}

export function zFor(tables: WhoTables, indicator: Indicator, birthIso: string, m: Measurement): number | null {
  const v = valueOf(m, indicator);
  if (v === null) return null;
  const lms = lmsAt(tables[indicator], calcAge(birthIso, m.date).decimalMonths);
  return lms ? zScore(v, lms, indicator) : null;
}

/**
 * Đánh giá lần đo mới nhất của một bé. Có xét "tụt kênh": z-score chiều cao hoặc cân nặng
 * giảm từ 1,0 trở lên so với một lần đo trước đó ít nhất 60 ngày (trong vòng 18 tháng).
 */
export function assessGrowth(tables: WhoTables, birthIso: string, measurements: Measurement[]): GrowthAssessment | null {
  const sorted = [...measurements].filter((m) => !m.deleted).sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  if (!latest) return null;
  const ageMonths = calcAge(birthIso, latest.date).decimalMonths;
  const results: IndicatorResult[] = [];

  for (const indicator of ['chieuCao', 'canNang', 'bmi'] as Indicator[]) {
    const v = valueOf(latest, indicator);
    const z = zFor(tables, indicator, birthIso, latest);
    if (v === null || z === null) continue;
    const zone = classifyZ(z);
    let dropped = false;
    if (indicator !== 'bmi') {
      for (const prev of sorted.slice(0, -1)) {
        const gap = diffDays(prev.date, latest.date);
        if (gap < CHANNEL_MIN_DAYS || gap > 550) continue;
        const pz = zFor(tables, indicator, birthIso, prev);
        if (pz !== null && pz - z >= CHANNEL_DROP_Z) dropped = true;
      }
    }
    let advice: Advice = 'binh-thuong';
    if (zone === 'duoi-2sd' || zone === 'tren-2sd' || dropped) advice = 'hoi-bac-si';
    else if (indicator === 'bmi' && zone === 'hoi-cao') advice = 'theo-doi';
    let text = describeZone(indicator, zone);
    if (dropped) {
      text += ` ${INDICATOR_NAMES[indicator]} đang tụt kênh tăng trưởng so với lần đo trước – nên hỏi bác sĩ.`;
    } else if (advice === 'theo-doi') {
      text += ' Nên để ý bữa ăn và tăng vận động.';
    }
    results.push({ indicator, value: v, z, zone, advice, text, droppedChannel: dropped });
  }
  if (results.length === 0) return null;

  const advice: Advice = results.some((r) => r.advice === 'hoi-bac-si')
    ? 'hoi-bac-si'
    : results.some((r) => r.advice === 'theo-doi')
      ? 'theo-doi'
      : 'binh-thuong';

  const tags: string[] = [];
  const get = (i: Indicator) => results.find((r) => r.indicator === i);
  const bmi = get('bmi');
  if (bmi && bmi.z > 1) tags.push('bmi-cao');
  if (bmi && bmi.z < -2) tags.push('bmi-thap');
  const h = get('chieuCao');
  if (h && h.z < -2) tags.push('chieu-cao-thap');
  const w = get('canNang');
  if (w && w.z < -2) tags.push('can-nang-thap');
  if (tags.length === 0) tags.push('on');

  return { date: latest.date, ageMonths, results, advice, tags };
}

export const ADVICE_LABEL: Record<Advice, string> = {
  'binh-thuong': 'Trong khoảng bình thường',
  'theo-doi': 'Nên để ý thêm',
  'hoi-bac-si': 'Nên hỏi bác sĩ',
};
