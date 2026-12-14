// Xuất lịch ra file .ics để thêm vào app Lịch của điện thoại (nhắc được cả khi Nhà Trí đang đóng).
import type { EnglishClass, ScheduleBlock } from '../types';
import { addDays, timeToMinutes, minutesToTime, weekday } from './date';

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function esc(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function stamp(dateIso: string, hhmm: string): string {
  return `${dateIso.replace(/-/g, '')}T${hhmm.replace(':', '')}00`;
}

export interface IcsOptions {
  childName: string;
  startDate: string;
  blocks: ScheduleBlock[];
  classes: EnglishClass[];
  leadMinutes: number;
  types: string[];
}

export function buildIcs({ childName, startDate, blocks, classes, leadMinutes, types }: IcsOptions): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nha Tri//VI', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(`Nhà Trí – ${childName}`)}`];
  const event = (uid: string, date: string, start: string, minutes: number, title: string, rrule: string) => {
    const end = minutesToTime(timeToMinutes(start) + Math.max(minutes, 10));
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}@nha-tri`,
      `DTSTAMP:${stamp(startDate, '00:00')}`,
      `DTSTART:${stamp(date, start)}`,
      `DTEND:${stamp(date, end)}`,
      `RRULE:${rrule}`,
      `SUMMARY:${esc(`${childName}: ${title}`)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(`${childName}: ${title}`)}`,
      `TRIGGER:-PT${leadMinutes}M`,
      'END:VALARM',
      'END:VEVENT',
    );
  };
  for (const b of blocks) {
    if (!types.includes(b.type)) continue;
    event(`${childName}-${b.id}`, startDate, b.time, b.minutes, b.label, 'FREQ=DAILY');
  }
  for (const c of classes) {
    let d = startDate;
    while (weekday(d) !== c.weekday) d = addDays(d, 1);
    const minutes = timeToMinutes(c.end) - timeToMinutes(c.start);
    event(`${childName}-ta-${c.id}`, d, c.start, minutes, c.place ? `Học tiếng Anh ở ${c.place}` : 'Học tiếng Anh ở trung tâm', `FREQ=WEEKLY;BYDAY=${DAY_CODES[c.weekday]}`);
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
