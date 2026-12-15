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
  it('gom việc theo thứ trong tuần, có chuông báo', () => {
    const english: ScheduleBlock = { id: 'ta', time: '19:45', minutes: 90, type: 'tieng-anh', label: 'Học tiếng Anh ở trung tâm' };
    const late: ScheduleBlock = { id: 'c', time: '21:45', minutes: 0, type: 'di-ngu', label: 'Đi ngủ (muộn hơn)' };
    const englishDay = [blocks[1], english, late];
    // 14/12/2026 là thứ Hai. Ví dụ: tiếng Anh thứ 2, 4, 5.
    const week = [blocks, englishDay, blocks, englishDay, englishDay, blocks, blocks];
    const ics = buildIcs({ childName: 'Trí; Anh', startDate: '2026-12-15', week, leadMinutes: 10, types: ['hoc', 'di-ngu', 'tieng-anh'] });
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(4);
    // Học cùng mẹ: các ngày không có tiếng Anh, bắt đầu thứ Ba 15/12
    expect(ics).toContain('DTSTART:20261215T191500');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=SU,TU,FR,SA');
    // Tiếng Anh thứ 2, 4, 5 – ngày gần nhất là thứ Tư 16/12
    expect(ics).toContain('DTSTART:20261216T194500');
    expect(ics).toContain('DTEND:20261216T211500');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,TH');
    expect(ics).toContain('DTSTART:20261216T214500');
    expect(ics).toContain('TRIGGER:-PT10M');
    expect(ics).toContain('Trí\\; Anh');
    expect(ics).not.toContain('Chơi');
  });
  it('việc có đủ 7 ngày thì lặp hằng ngày', () => {
    const ics = buildIcs({ childName: 'Trí Em', startDate: '2026-12-14', week: Array(7).fill(blocks), leadMinutes: 5, types: ['di-ngu'] });
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(1);
    expect(ics).toContain('RRULE:FREQ=DAILY');
    expect(ics).toContain('DTSTART:20261214T204500');
  });
});
