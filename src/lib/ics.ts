// Xuất lịch ra file .ics để thêm vào app Lịch của điện thoại (nhắc được cả khi Nhà Trí đang đóng).
import type { ScheduleBlock } from '../types';
import { addDays, timeToMinutes, minutesToTime, weekday } from './date';

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function esc(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function stamp(dateIso: string, hhmm: string): string {
  return `${dateIso.replace(/-/g, '')}T${hhmm.replace(':', '')}00`;
}

export interface IcsOptions {
  childName: string;
  startDate: string;
  /** Lịch đầy đủ của từng thứ: week[0] = Chủ nhật … week[6] = Thứ bảy (đã gồm buổi tiếng Anh, ngày đi học/ở nhà). */
  week: ScheduleBlock[][];
  leadMinutes: number;
  types: string[];
}

/** Mỗi việc thành một sự kiện lặp hằng tuần vào đúng những thứ có việc đó. */
export function buildIcs({ childName, startDate, week, leadMinutes, types }: IcsOptions): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nha Tri//VI', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(`Nhà Trí – ${childName}`)}`];
  const groups = new Map<string, { block: ScheduleBlock; days: number[] }>();
  for (let wd = 0; wd < 7; wd++) {
    for (const b of week[wd] ?? []) {
      if (!types.includes(b.type)) continue;
      const key = `${b.time}|${b.minutes}|${b.type}|${b.label}`;
      const g = groups.get(key);
      if (g) g.days.push(wd);
      else groups.set(key, { block: b, days: [wd] });
    }
  }
  let n = 0;
  for (const { block, days } of groups.values()) {
    let d = startDate;
    while (!days.includes(weekday(d))) d = addDays(d, 1);
    const end = minutesToTime(Math.min(timeToMinutes(block.time) + Math.max(block.minutes, 10), 23 * 60 + 59));
    const title = `${childName}: ${block.label}`;
    const rrule = days.length === 7 ? 'FREQ=DAILY' : `FREQ=WEEKLY;BYDAY=${days.map((x) => DAY_CODES[x]).join(',')}`;
    n += 1;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${childName}-${n}-${block.time.replace(':', '')}@nha-tri`,
      `DTSTAMP:${stamp(startDate, '00:00')}`,
      `DTSTART:${stamp(d, block.time)}`,
      `DTEND:${stamp(d, end)}`,
      `RRULE:${rrule}`,
      `SUMMARY:${esc(title)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(title)}`,
      `TRIGGER:-PT${leadMinutes}M`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
