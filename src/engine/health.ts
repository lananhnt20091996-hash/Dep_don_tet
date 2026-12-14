// Nhắc khám định kỳ 6 tháng/lần.
import type { HealthEntry } from '../types';
import { addMonths, diffDays } from '../lib/date';

export const CHECKUP_INTERVAL_MONTHS = 6;

export interface CheckupStatus {
  lastDate?: string;
  dueDate?: string;
  /** Số ngày còn lại (âm = đã quá hạn). undefined nếu chưa ghi lần khám nào. */
  daysLeft?: number;
  due: boolean;
  text: string;
}

export function checkupStatus(entries: HealthEntry[], today: string): CheckupStatus {
  const checkups = entries
    .filter((e) => !e.deleted && e.kind === 'kham' && e.checkup)
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = checkups[checkups.length - 1];
  if (!last) {
    return { due: true, text: 'Chưa ghi lần khám định kỳ nào. Nên khám sức khỏe định kỳ 6 tháng/lần.' };
  }
  const dueDate = addMonths(last.date, CHECKUP_INTERVAL_MONTHS);
  const daysLeft = diffDays(today, dueDate);
  let text: string;
  if (daysLeft < 0) text = `Đã quá hạn khám định kỳ ${-daysLeft} ngày.`;
  else if (daysLeft <= 30) text = `Sắp đến hạn khám định kỳ (còn ${daysLeft} ngày).`;
  else text = `Lần khám định kỳ tới: còn ${daysLeft} ngày.`;
  return { lastDate: last.date, dueDate, daysLeft, due: daysLeft <= 30, text };
}
