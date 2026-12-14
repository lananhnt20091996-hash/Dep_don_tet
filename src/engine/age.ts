// Tính tuổi theo ngày hiện tại (năm + tháng).
import { diffDays, parseISO } from '../lib/date';

export interface Age {
  years: number;
  months: number;
  /** Tổng số tháng tuổi tròn */
  totalMonths: number;
  /** Tổng số ngày tuổi */
  days: number;
  /** Tháng tuổi dạng thập phân (theo quy ước WHO: 30,4375 ngày/tháng) */
  decimalMonths: number;
}

export function calcAge(birthIso: string, onIso: string): Age {
  const b = parseISO(birthIso);
  const t = parseISO(onIso);
  let total = (t.y - b.y) * 12 + (t.m - b.m);
  if (t.d < b.d) total -= 1;
  if (total < 0) total = 0;
  const days = Math.max(0, diffDays(birthIso, onIso));
  return {
    years: Math.floor(total / 12),
    months: total % 12,
    totalMonths: total,
    days,
    decimalMonths: days / 30.4375,
  };
}

export function formatAge(age: Age): string {
  if (age.years === 0) return `${age.months} tháng`;
  if (age.months === 0) return `${age.years} tuổi`;
  return `${age.years} tuổi ${age.months} tháng`;
}

/** Số ngày còn lại đến sinh nhật kế tiếp. */
export function daysToBirthday(birthIso: string, onIso: string): number {
  const b = parseISO(birthIso);
  const t = parseISO(onIso);
  const pad = (n: number) => String(n).padStart(2, '0');
  let next = `${t.y}-${pad(b.m)}-${pad(b.d)}`;
  if (diffDays(onIso, next) < 0) next = `${t.y + 1}-${pad(b.m)}-${pad(b.d)}`;
  return diffDays(onIso, next);
}
