import { describe, expect, it } from 'vitest';
import { dueReminders } from './notify';
import { buildIcs } from './ics';
import type { ScheduleBlock } from '../types';

const blocks: ScheduleBlock[] = [
  { id: 'a', time: '19:15', minutes: 35, type: 'hoc', label: 'Học cùng mẹ' },
  { id: 'b', time: '19:20', minutes: 30, type: 'choi', label: 'Chơi' },
  { id: 'c', time: '20:45', minutes: 0, type: 'di-ngu', label: 'Đi ngủ' },
];
const entries = [{ childName: 'Trí Anh', childId: 'quoc-tri', blocks }];

describe('nhắc việc', () => {
  it('nhắc trước đúng số phút, chỉ các loại đã chọn', () => {
    const due = dueReminders(entries, '2026-12-14', 19 * 60 + 9, 19 * 60 + 10, 5, ['hoc', 'di-ngu']);
    expect(due).toEqual([{ key: '2026-12-14|quoc-tri|a', title: 'Trí Anh · 19:15', body: '5 phút nữa: Học cùng mẹ' }]);
    expect(dueReminders(entries, '2026-12-14', 19 * 60 + 10, 19 * 60 + 11, 5, ['hoc', 'di-ngu'])).toEqual([]);
  });
  it('không bỏ sót khi app ngủ vài phút rồi thức lại', () => {
    const due = dueReminders(entries, '2026-12-14', 19 * 60, 20 * 60 + 50, 5, ['hoc', 'choi', 'di-ngu']);
    expect(due.map((d) => d.key.split('|')[2])).toEqual(['a', 'b', 'c']);
  });
});

describe('xuất lịch .ics', () => {
  it('tạo sự kiện lặp hằng ngày có chuông báo và buổi tiếng Anh hằng tuần', () => {
    const ics = buildIcs({
      childName: 'Trí Anh', startDate: '2026-12-14', blocks, leadMinutes: 10, types: ['hoc', 'di-ngu'],
      classes: [{ id: 'k', updatedAt: 0, childId: 'quoc-tri', weekday: 6, start: '09:00', end: '10:30' }],
    });
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(3);
    expect(ics).toContain('DTSTART:20261214T191500');
    expect(ics).toContain('RRULE:FREQ=DAILY');
    expect(ics).toContain('TRIGGER:-PT10M');
    expect(ics).toContain('DTSTART:20261219T090000');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=SA');
    expect(ics).not.toContain('Chơi');
  });
});
