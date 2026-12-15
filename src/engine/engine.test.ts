import { describe, expect, it } from 'vitest';
import { calcAge, daysToBirthday, formatAge } from './age';
import { lifePathNumber } from './numerology';
import { assessGrowth, bmiOf, classifyZ, lmsAt, valueAtZ, zScore, type LmsRow, type WhoTables } from './who';
import {
  bandForAge, buildDaySchedule, checkSchedule, currentAndNext, defaultBlocks, defaultSchoolBlocks, isSchoolDay, migrateSchedule,
  SCHEDULE_TEMPLATE_VERSION, scheduleTotals,
  type ScheduleBand,
} from './schedule';
import { curriculumProgress, paceOf, partStatus, pickReviewItems, todayPlan } from './review';
import { pickSiblingActivities } from './sibling';
import { assessSpeech } from './speech';
import { checkDanger, type DangerConfig } from './danger';
import { checkupStatus } from './health';
import { generateSuggestions, isEligible, MAX_SUGGESTIONS, MIN_SUGGESTIONS } from './suggestions';
import { buildWeeklyReport } from './report';
import type { Child, DayLog, EnglishClass, HealthEntry, LessonRecord, Measurement, PartLog, Rating, Subject, Milestone, PlayActivity, Session, SiblingActivity, SpeechGame, SpeechLog, SuggestionTemplate, Schedule } from '../types';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const json = <T,>(name: string): T => JSON.parse(readFileSync(join(dataDir, name), 'utf8')) as T;

const tables: WhoTables = {
  chieuCao: json<{ duLieu: LmsRow[] }>('who/be-trai-chieu-cao.json').duLieu,
  canNang: json<{ duLieu: LmsRow[] }>('who/be-trai-can-nang.json').duLieu,
  bmi: json<{ duLieu: LmsRow[] }>('who/be-trai-bmi.json').duLieu,
};
const seed = json<{ children: Omit<Child, 'updatedAt'>[] }>('children.json');
const quocTri = { ...seed.children[0], updatedAt: 0 } as Child;
const minhTri = { ...seed.children[1], updatedAt: 0 } as Child;
const bands = json<{ bands: ScheduleBand[] }>('schedule-templates.json').bands;
const pool = json<{ items: SuggestionTemplate[] }>('suggestions.json').items;
const milestones = json<{ items: Milestone[] }>('milestones.json').items;
const activities = json<{ hocQuaChoi: PlayActivity[]; anhEmCungLam: SiblingActivity[]; luyenNoi: SpeechGame[] }>('activities.json');
const danger = json<DangerConfig>('danger-signs.json');
const sessions: Session[] = readdirSync(join(dataDir, 'curriculum'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .flatMap((f) => json<{ sessions: Session[] }>(`curriculum/${f}`).sessions);

const rec = (sessionId: string, date: string, ratings: Partial<Record<Subject, Rating>> = {}, reviewed: LessonRecord['reviewed'] = {}): LessonRecord => ({
  id: sessionId, updatedAt: 0, childId: 'quoc-tri', sessionId, date,
  ratings: { 'tieng-viet': 'tot', toan: 'tot', viet: 'tot', ...ratings }, reviewed,
});
/** Một lần ngồi học kiểu mới: chấm và ghi chú từng nhiệm vụ. */
const sit = (date: string, parts: PartLog[], reviewed: LessonRecord['reviewed'] = {}): LessonRecord => ({
  id: `bh_${date}`, updatedAt: 0, childId: 'quoc-tri', date, parts, reviewed,
});
const log = (partId: string, result: PartLog['result'], extra: Partial<PartLog> = {}): PartLog => ({
  partId, subject: partId.endsWith('-tv') ? 'tieng-viet' : partId.endsWith('-toan') ? 'toan' : 'viet', result, ...extra,
});
const planIds = (records: LessonRecord[]) => todayPlan(sessions, records).map((p) => p.item.partId);
const meas = (date: string, heightCm?: number, weightKg?: number): Measurement => ({ id: date, updatedAt: 0, childId: 'x', date, heightCm, weightKg });

describe('tính tuổi', () => {
  it('tính đúng tuổi hai bé ngày 14/12/2026', () => {
    expect(formatAge(calcAge('2021-03-01', '2026-12-14'))).toBe('5 tuổi 9 tháng');
    expect(formatAge(calcAge('2024-01-05', '2026-12-14'))).toBe('2 tuổi 11 tháng');
  });
  it('chưa đến ngày sinh trong tháng thì chưa tròn tháng', () => {
    expect(calcAge('2024-01-05', '2027-01-04').totalMonths).toBe(35);
    expect(calcAge('2024-01-05', '2027-01-05').totalMonths).toBe(36);
    expect(formatAge(calcAge('2024-01-05', '2027-01-05'))).toBe('3 tuổi');
  });
  it('trẻ dưới 1 tuổi chỉ hiện tháng, không âm khi ngày trước ngày sinh', () => {
    expect(formatAge(calcAge('2026-06-10', '2026-12-14'))).toBe('6 tháng');
    expect(calcAge('2026-06-10', '2026-01-01').totalMonths).toBe(0);
  });
  it('đếm ngày đến sinh nhật', () => {
    expect(daysToBirthday('2024-01-05', '2026-12-14')).toBe(22);
    expect(daysToBirthday('2021-03-01', '2027-03-01')).toBe(0);
  });
});

describe('số chủ đạo', () => {
  it('Quốc Trí = 9, Minh Trí = 5', () => {
    expect(lifePathNumber('2021-03-01')).toBe(9);
    expect(lifePathNumber('2024-01-05')).toBe(5);
  });
  it('giữ nguyên số 11, 22, 33', () => {
    expect(lifePathNumber('2009-09-09')).toBe(11); // 29 → 11
    expect(lifePathNumber('2011-09-09')).toBe(22);
    expect(lifePathNumber('1960-08-09')).toBe(33);
  });
  it('rút gọn nhiều lần đến khi còn 1 chữ số', () => {
    expect(lifePathNumber('1999-09-29')).toBe(3); // 1+9+9+9+0+9+2+9 = 48 → 12 → 3
    expect(lifePathNumber('1992-11-29')).toBe(7); // 34 → 7
  });
});

describe('chuẩn WHO', () => {
  it('tra đúng trung vị của WHO', () => {
    expect(lmsAt(tables.chieuCao, 36)!.M).toBeCloseTo(96.1, 1);
    expect(lmsAt(tables.canNang, 36)!.M).toBeCloseTo(14.3, 1);
    expect(lmsAt(tables.chieuCao, 61)!.M).toBeCloseTo(110.3, 1);
    expect(lmsAt(tables.canNang, 121)).toBeNull();
    expect(lmsAt(tables.chieuCao, -1)).toBeNull();
  });
  it('nội suy giữa hai tháng', () => {
    const a = lmsAt(tables.chieuCao, 36)!.M;
    const b = lmsAt(tables.chieuCao, 37)!.M;
    expect(lmsAt(tables.chieuCao, 36.5)!.M).toBeCloseTo((a + b) / 2, 6);
  });
  it('z-score và giá trị tại z là hai phép ngược nhau', () => {
    const lms = lmsAt(tables.canNang, 48)!;
    expect(zScore(lms.M, lms, 'canNang')).toBeCloseTo(0, 6);
    expect(zScore(valueAtZ(lms, -2), lms, 'canNang')).toBeCloseTo(-2, 6);
    expect(zScore(valueAtZ(lms, 2), lms, 'canNang')).toBeCloseTo(2, 6);
  });
  it('phân vùng theo ±1SD, ±2SD', () => {
    expect(classifyZ(-2.4)).toBe('duoi-2sd');
    expect(classifyZ(-1.5)).toBe('hoi-thap');
    expect(classifyZ(0.3)).toBe('binh-thuong');
    expect(classifyZ(1.4)).toBe('hoi-cao');
    expect(classifyZ(2.01)).toBe('tren-2sd');
  });
  it('đánh giá số đo ban đầu của hai bé', () => {
    const a = assessGrowth(tables, quocTri.birthDate, [meas('2026-12-14', 109, 17.5)])!;
    const h = a.results.find((r) => r.indicator === 'chieuCao')!;
    expect(h.zone).toBe('hoi-thap');
    expect(h.text).toContain('hơi thấp hơn trung bình');
    expect(a.advice).toBe('binh-thuong');
    expect(a.tags).toEqual(['on']);

    const b = assessGrowth(tables, minhTri.birthDate, [meas('2026-12-14', 97, 16.2)])!;
    expect(b.results.find((r) => r.indicator === 'chieuCao')!.zone).toBe('binh-thuong');
    expect(bmiOf(97, 16.2)).toBeCloseTo(17.2, 1);
    expect(b.results.find((r) => r.indicator === 'bmi')!.zone).toBe('hoi-cao');
    expect(b.advice).toBe('theo-doi');
    expect(b.tags).toContain('bmi-cao');
  });
  it('ngoài ±2SD thì khuyên hỏi bác sĩ', () => {
    const a = assessGrowth(tables, quocTri.birthDate, [meas('2026-12-14', 101, 17.5)])!;
    expect(a.advice).toBe('hoi-bac-si');
    expect(a.results[0].text).toContain('nên hỏi bác sĩ');
    expect(a.tags).toContain('chieu-cao-thap');
  });
  it('phát hiện tụt kênh tăng trưởng', () => {
    const a = assessGrowth(tables, quocTri.birthDate, [meas('2026-06-14', 112, 19.5), meas('2026-12-14', 112.3, 17.4)])!;
    const w = a.results.find((r) => r.indicator === 'canNang')!;
    expect(w.droppedChannel).toBe(true);
    expect(a.advice).toBe('hoi-bac-si');
    const ok = assessGrowth(tables, quocTri.birthDate, [meas('2026-06-14', 106, 16.6), meas('2026-12-14', 109, 17.5)])!;
    expect(ok.results.every((r) => !r.droppedChannel)).toBe(true);
  });
  it('chỉ có chiều cao thì vẫn đánh giá được', () => {
    const a = assessGrowth(tables, quocTri.birthDate, [meas('2026-12-14', 109)])!;
    expect(a.results.map((r) => r.indicator)).toEqual(['chieuCao']);
    expect(assessGrowth(tables, quocTri.birthDate, [])).toBeNull();
  });
});

describe('lịch hằng ngày', () => {
  it('chọn khung theo tuổi', () => {
    expect(bandForAge(bands, 35).id).toBe('duoi-3');
    expect(bandForAge(bands, 36).id).toBe('3-4');
    expect(bandForAge(bands, 69).id).toBe('5');
    expect(bandForAge(bands, 72).id).toBe('6-len');
  });
  it('mọi khung mặc định đạt mục tiêu ngủ, vận động, màn hình', () => {
    for (const band of bands) {
      const check = checkSchedule(band, scheduleTotals(defaultBlocks(band)));
      expect(check.sleep.ok, `${band.id}: ${check.sleep.text}`).toBe(true);
      expect(check.active.ok, `${band.id}: ${check.active.text}`).toBe(true);
      expect(check.screen.ok, `${band.id}: ${check.screen.text}`).toBe(true);
    }
  });
  it('mục tiêu ngủ đúng yêu cầu: 3–5 tuổi 10–13 giờ, từ 6 tuổi 9–12 giờ', () => {
    expect(bandForAge(bands, 40).sleepHours).toEqual([10, 13]);
    expect(bandForAge(bands, 65).sleepHours).toEqual([10, 13]);
    expect(bandForAge(bands, 80).sleepHours).toEqual([9, 12]);
    expect(bandForAge(bands, 40).activityMinutes).toBe(180);
    expect(bandForAge(bands, 65).activityMinutes).toBe(60);
  });
  it('ngày có tiếng Anh: thêm buổi ở trung tâm, bỏ giờ học ở nhà và khối trùng giờ', () => {
    const base = defaultBlocks(bandForAge(bands, 69));
    const cls: EnglishClass = { id: 'c1', updatedAt: 0, childId: 'quoc-tri', weekday: 3, start: '16:30', end: '18:00', place: 'trung tâm ABC' };
    const day = buildDaySchedule(base, [cls], 3);
    expect(day.some((b) => b.type === 'tieng-anh' && b.minutes === 90)).toBe(true);
    expect(day.some((b) => b.type === 'hoc')).toBe(false);
    expect(day.some((b) => b.type === 'van-dong' && b.time === '16:30')).toBe(false);
    expect(day.some((b) => b.type === 'an-chinh' && b.time === '18:00')).toBe(true);
    const other = buildDaySchedule(base, [cls], 4);
    expect(other.some((b) => b.type === 'tieng-anh')).toBe(false);
    expect(other.some((b) => b.type === 'hoc')).toBe(true);
  });
  it('ngày đi học: có khối ở trường 8:00–17:00 và vẫn đạt mục tiêu ngủ, vận động', () => {
    for (const band of bands) {
      const blocks = defaultSchoolBlocks(band);
      const school = blocks.find((b) => b.type === 'truong');
      expect(school?.time, band.id).toBe('08:00');
      expect(school?.minutes, band.id).toBe(540);
      // Không có việc ở nhà nào chen vào giờ ở trường.
      expect(blocks.filter((b) => b.time > '08:00' && b.time < '17:00'), band.id).toEqual([]);
      const totals = scheduleTotals(blocks);
      expect(totals.estimated).toBe(true);
      const check = checkSchedule(band, totals);
      expect(check.sleep.ok, `${band.id}: ${check.sleep.text}`).toBe(true);
      expect(check.active.ok, `${band.id}: ${check.active.text}`).toBe(true);
      expect(check.sleep.text).toContain('ước tính');
    }
    expect(scheduleTotals(defaultBlocks(bands[0])).estimated).toBe(false);
  });
  it('ngày đi học: không ăn sáng ở nhà, 7:30 ra khỏi nhà, ăn sáng ở trường', () => {
    for (const band of bands) {
      const blocks = defaultSchoolBlocks(band);
      expect(blocks.some((b) => b.type === 'an-chinh' && b.time < '08:00'), band.id).toBe(false);
      expect(blocks.find((b) => b.time === '07:30')?.label, band.id).toContain('Ra khỏi nhà');
      expect(blocks.find((b) => b.type === 'truong')?.label, band.id).toContain('ăn sáng');
      expect(blocks.find((b) => b.type === 'thuc-day')!.time < '07:30', band.id).toBe(true);
      // Ngày ở nhà vẫn có bữa sáng.
      expect(defaultBlocks(band).some((b) => b.label === 'Bữa sáng'), band.id).toBe(true);
    }
  });
  it('nâng lịch đã lưu: bỏ bữa sáng mặc định ngày đi học, thêm mục ra khỏi nhà, giữ phần mẹ đã sửa', () => {
    const old = [
      { id: '5-t1', time: '06:15', minutes: 30, type: 'thuc-day' as const, label: 'Dậy sớm (mẹ đã sửa)' },
      { id: '5-t2', time: '07:00', minutes: 30, type: 'an-chinh' as const, label: 'Bữa sáng' },
      { id: '5-t3', time: '08:00', minutes: 540, type: 'truong' as const, label: 'Ở trường mầm non (ăn trưa, ngủ trưa, học và chơi ở lớp)', napMinutes: 80, activeMinutes: 45 },
      { id: 'b_x', time: '17:30', minutes: 30, type: 'khac' as const, label: 'Học bơi' },
      { id: '5-t5', time: '18:15', minutes: 30, type: 'an-chinh' as const, label: 'Bữa tối' },
      { id: '5-t8', time: '20:45', minutes: 0, type: 'di-ngu' as const, label: 'Đi ngủ' },
    ];
    const saved: Pick<Schedule, 'schoolBlocks' | 'schoolDays' | 'templateVersion'> = { schoolBlocks: old, schoolDays: [1, 2, 3, 4, 5] };
    const next = migrateSchedule(saved)!;
    expect(next.templateVersion).toBe(SCHEDULE_TEMPLATE_VERSION);
    expect(next.schoolDays).toEqual([1, 2, 3, 4, 5]);
    expect(next.schoolBlocks!.map((b) => `${b.time} ${b.label}`)).toEqual([
      '06:15 Dậy sớm (mẹ đã sửa)',
      '07:30 Ra khỏi nhà đi học (ăn sáng ở trường)',
      '08:00 Ở trường mầm non (ăn sáng, ăn trưa, ngủ trưa, học và chơi ở lớp)',
      '17:30 Học bơi',
      '18:15 Bữa tối',
      '20:45 Đi ngủ',
    ]);
    expect(next.schoolBlocks!.find((b) => b.type === 'truong')).toMatchObject({ napMinutes: 80, activeMinutes: 45 });
    // Đã nâng rồi thì không làm lại; lịch mới tạo cũng không cần nâng.
    expect(migrateSchedule(next)).toBeNull();
    expect(migrateSchedule({ schoolBlocks: defaultSchoolBlocks(bands[2]), templateVersion: SCHEDULE_TEMPLATE_VERSION })).toBeNull();
    // Bữa sáng mẹ tự đặt tên khác thì giữ nguyên.
    const custom = migrateSchedule({ schoolBlocks: [{ ...old[1], label: 'Uống sữa ở nhà' }, old[2]] })!;
    expect(custom.schoolBlocks!.some((b) => b.label === 'Uống sữa ở nhà')).toBe(true);
    // Lịch cũ chưa có ngày đi học thì chỉ đánh dấu đời mới.
    expect(migrateSchedule({})).toEqual({ schoolBlocks: undefined, templateVersion: SCHEDULE_TEMPLATE_VERSION });
  });
  it('đi học thứ 2–thứ 6, nghỉ cuối tuần và khi mẹ bật nghỉ dài ngày', () => {
    expect([0, 1, 2, 3, 4, 5, 6].filter((d) => isSchoolDay(d))).toEqual([1, 2, 3, 4, 5]);
    expect(isSchoolDay(6, [1, 2, 3, 4, 5, 6])).toBe(true);
    expect(isSchoolDay(2, [1, 2, 3, 4, 5], true)).toBe(false);
  });
  it('tiếng Anh buổi tối 19:45–21:15: bỏ học ở nhà và đọc truyện trùng giờ, lùi giờ ngủ sau tan học 30 phút', () => {
    const band = bandForAge(bands, 69);
    const base = defaultSchoolBlocks(band);
    const cls: EnglishClass = { id: 'c2', updatedAt: 0, childId: 'quoc-tri', weekday: 1, start: '19:45', end: '21:15' };
    const day = buildDaySchedule(base, [cls], 1);
    expect(day.some((b) => b.type === 'hoc')).toBe(false);
    expect(day.some((b) => b.type === 'doc-truyen')).toBe(false);
    expect(day.find((b) => b.type === 'tieng-anh')).toMatchObject({ time: '19:45', minutes: 90 });
    expect(day.find((b) => b.type === 'di-ngu')?.time).toBe('21:45');
    expect(day.filter((b) => b.type === 'di-ngu').length).toBe(1);
    expect(day.some((b) => b.type === 'an-chinh' && b.time === '18:15')).toBe(true);
    expect(day.some((b) => b.type === 'truong')).toBe(true);
    // Ngủ muộn hơn nhưng vẫn trong khoảng 10–13 giờ (đêm 8 giờ 45 + trưa ở trường).
    expect(checkSchedule(band, scheduleTotals(day)).sleep.ok).toBe(true);
    // Ngày không có tiếng Anh giữ nguyên giờ ngủ, có học ở nhà và đọc truyện.
    const other = buildDaySchedule(base, [cls], 2);
    expect(other.find((b) => b.type === 'di-ngu')?.time).toBe('20:45');
    expect(other.some((b) => b.type === 'hoc')).toBe(true);
    expect(other.some((b) => b.type === 'doc-truyen')).toBe(true);
    // Buổi học ban ngày không làm đổi giờ ngủ.
    const noon: EnglishClass = { ...cls, id: 'c3', start: '09:00', end: '10:30', weekday: 6 };
    expect(buildDaySchedule(defaultBlocks(band), [noon], 6).find((b) => b.type === 'di-ngu')?.time).toBe('20:45');
  });
  it('tìm việc đang diễn ra và việc kế tiếp', () => {
    const base = defaultBlocks(bandForAge(bands, 69));
    const { current, next } = currentAndNext(base, 12 * 60 + 45);
    expect(current?.type).toBe('ngu-trua');
    expect(next?.time).toBe('14:30');
    expect(currentAndNext(base, 5 * 60).current).toBeUndefined();
  });
});

describe('lộ trình học và chọn bài ôn', () => {
  it('giáo án đủ 12 tuần × 5 buổi, đúng cấu trúc', () => {
    expect(sessions.length).toBe(60);
    const ids = new Set(sessions.map((s) => s.id));
    expect(ids.size).toBe(60);
    for (const s of sessions) {
      expect(s.id).toMatch(/^t\d\db[1-5]$/);
      expect(s.minutes, s.id).toBeGreaterThanOrEqual(30);
      expect(s.minutes, s.id).toBeLessThanOrEqual(40);
      expect(s.parts.map((p) => p.subject), s.id).toEqual(['tieng-viet', 'toan', 'viet']);
      expect(s.parts.reduce((t, p) => t + p.minutes, 0) + s.game.minutes, s.id).toBe(s.minutes);
      expect(s.reviewItems.map((r) => r.id), s.id).toEqual([`${s.id}-tv`, `${s.id}-toan`, `${s.id}-viet`]);
      expect(['o-to', 've'], s.id).toContain(s.game.theme);
      expect(s.goals.length, s.id).toBeGreaterThan(0);
      expect(s.materials.length, s.id).toBeGreaterThan(0);
      for (const p of s.parts) {
        expect(p.steps.length, s.id).toBeGreaterThanOrEqual(2);
        // Mẹ theo sát: phần nào cũng có dấu hiệu “đạt”; buổi dạy mới có phép thử nhanh để bỏ qua nếu con đã biết.
        expect(p.passWhen?.trim(), `${s.id} ${p.subject} thiếu passWhen`).toBeTruthy();
        if (s.session < 5) expect(p.skipIf?.trim(), `${s.id} ${p.subject} thiếu skipIf`).toBeTruthy();
      }
      if (s.session < 5) expect(s.parts[2].watch?.trim(), `${s.id} phần viết thiếu watch`).toBeTruthy();
      // Tập viết là trọng tâm: không ngắn hơn hai phần kia.
      expect(s.parts[2].minutes, s.id).toBeGreaterThanOrEqual(Math.max(s.parts[0].minutes, s.parts[1].minutes));
    }
    expect(new Set(sessions.map((s) => s.game.name)).size, 'tên trò chơi không trùng nhau').toBe(60);
    for (let w = 1; w <= 12; w++) {
      const themes = new Set(sessions.filter((s) => s.week === w).map((s) => s.game.theme));
      expect(themes.size, `tuần ${w} cần cả trò ô tô và trò vẽ`).toBe(2);
    }
  });
  it('bài hôm nay: mỗi môn lấy phần đầu tiên chưa qua', () => {
    expect(planIds([])).toEqual(['t01b1-tv', 't01b1-toan', 't01b1-viet']);
    // bản ghi kiểu cũ (chấm theo cả buổi) vẫn được hiểu
    expect(planIds([rec('t01b1', '2026-12-14'), rec('t01b2', '2026-12-15')])).toEqual(['t01b3-tv', 't01b3-toan', 't01b3-viet']);
  });
  it('linh động: phần chưa được thì hôm sau học lại, các môn khác vẫn đi tiếp', () => {
    const d1 = sit('2026-12-14', [log('t01b1-tv', 'tot'), log('t01b1-toan', 'can-on'), log('t01b1-viet', 'hoc-lai', { note: 'Con cầm bút sát ngòi' })]);
    const plan = todayPlan(sessions, [d1]);
    expect(plan.map((p) => p.item.partId)).toEqual(['t01b2-tv', 't01b2-toan', 't01b1-viet']);
    const viet = plan[2];
    expect(viet.repeat).toBe(true);
    expect(viet.attempts).toBe(1);
    expect(viet.last).toMatchObject({ result: 'hoc-lai', note: 'Con cầm bút sát ngòi', samePart: true });
    // học lại xong chấm Tốt thì môn Viết mới sang phần kế
    const d2 = sit('2026-12-16', [log('t01b1-viet', 'tot')]);
    expect(planIds([d1, d2])).toEqual(['t01b2-tv', 't01b2-toan', 't01b2-viet']);
    expect(partStatus(sessions, [d1, d2]).get('t01b1-viet')).toMatchObject({ result: 'tot', attempts: 2 });
  });
  it('linh động: chỉ học một môn thì hai môn kia đứng yên', () => {
    const d1 = sit('2026-12-14', [log('t01b1-viet', 'tot')]);
    expect(planIds([d1])).toEqual(['t01b1-tv', 't01b1-toan', 't01b2-viet']);
  });
  it('ghi chú của phần trước đi theo sang bài sau để mẹ có hướng dạy', () => {
    const d1 = sit('2026-12-14', [log('t01b1-tv', 'tot', { note: 'Còn lẫn ô với ơ' })]);
    const tv = todayPlan(sessions, [d1])[0];
    expect(tv.item.partId).toBe('t01b2-tv');
    expect(tv.repeat).toBe(false);
    expect(tv.last).toMatchObject({ result: 'tot', note: 'Còn lẫn ô với ơ', samePart: false });
  });
  it('linh động: con hay làm được ngay (bỏ qua) thì môn đó đi nhanh, bài sau đưa sẵn 2 phần', () => {
    const d1 = sit('2026-12-14', [log('t01b1-toan', 'tot', { skipped: true }), log('t01b2-toan', 'tot', { skipped: true }), log('t01b1-viet', 'tot')]);
    expect(paceOf(sessions, [d1], 'toan')).toBe('nhanh');
    expect(paceOf(sessions, [d1], 'viet')).toBe('vua');
    expect(planIds([d1])).toEqual(['t01b1-tv', 't01b3-toan', 't01b4-toan', 't01b2-viet']);
  });
  it('linh động: chưa được 2 lần gần đây thì báo cần chậm lại', () => {
    const recs = [sit('2026-12-14', [log('t01b2-viet', 'hoc-lai')]), sit('2026-12-15', [log('t01b2-viet', 'hoc-lai')])];
    expect(paceOf(sessions, recs, 'viet')).toBe('cham');
    expect(curriculumProgress(sessions, recs).relearn).toBe(1);
  });
  it('dạy thẳng một phần ở xa trong kho thì lộ trình tự bỏ qua phần đó khi tới nơi', () => {
    const recs = [sit('2026-12-14', [log('t01b2-tv', 'tot')]), sit('2026-12-15', [log('t01b1-tv', 'tot')])];
    expect(planIds(recs)[0]).toBe('t01b3-tv');
  });
  it('nội dung chấm "cần ôn" được đưa vào buổi sau', () => {
    const picks = pickReviewItems(sessions, [rec('t01b1', '2026-12-14', { toan: 'can-on' })]);
    expect(picks.map((p) => p.id)).toEqual(['t01b1-toan']);
    expect(picks[0].reason).toBe('can-on');
  });
  it('ôn xong chấm "tốt" thì thôi, chấm "cần ôn" thì ôn tiếp', () => {
    const r1 = rec('t01b1', '2026-12-14', { toan: 'can-on', viet: 'can-on' });
    const r2 = rec('t01b2', '2026-12-15', {}, { 't01b1-toan': 'tot', 't01b1-viet': 'can-on' });
    expect(pickReviewItems(sessions, [r1, r2]).map((p) => p.id)).toEqual(['t01b1-viet']);
  });
  it('tối đa 3 mục, mục cần ôn lâu nhất đứng trước', () => {
    const recs = [
      rec('t01b1', '2026-12-14', { 'tieng-viet': 'can-on', toan: 'can-on' }),
      rec('t01b2', '2026-12-15', { 'tieng-viet': 'can-on', viet: 'can-on' }),
    ];
    const picks = pickReviewItems(sessions, recs);
    expect(picks.length).toBe(3);
    expect(picks[0].fromSessionId).toBe('t01b1');
    expect(picks[1].fromSessionId).toBe('t01b1');
  });
  it('không có mục cần ôn thì ôn cách quãng một mục từ 5 buổi trước', () => {
    const recs = sessions.slice(0, 6).map((s, i) => rec(s.id, `2026-12-${14 + i}`));
    const picks = pickReviewItems(sessions, recs);
    expect(picks.length).toBe(1);
    expect(picks[0].reason).toBe('on-cach-quang');
    expect(picks[0].fromSessionId).toBe('t01b2');
    expect(pickReviewItems(sessions, recs.slice(0, 2))).toEqual([]);
  });
  it('tính tiến độ', () => {
    const p = curriculumProgress(sessions, [rec('t01b1', '2026-12-14', { toan: 'can-on' })]);
    expect(p).toMatchObject({ done: 3, total: 180, percent: 2, currentWeek: 1, needReview: 1, relearn: 0, sittings: 1 });
    expect(p.bySubject.viet).toMatchObject({ done: 1, total: 60, pace: 'vua' });
    expect(p.bySubject.viet.current?.partId).toBe('t01b2-viet');
    const q = curriculumProgress(sessions, [sit('2026-12-14', [log('t01b1-tv', 'tot'), log('t01b1-viet', 'hoc-lai')])]);
    expect(q).toMatchObject({ done: 1, relearn: 1 });
    expect(q.bySubject.viet.current?.partId).toBe('t01b1-viet');
  });
});

describe('việc cho em khi mẹ dạy anh', () => {
  it('3–4 việc yên tĩnh cho em và 1–2 việc chung', () => {
    sessions.slice(0, 10).forEach((s, i) => {
      const plan = pickSiblingActivities(s, i, activities.hocQuaChoi, activities.anhEmCungLam);
      expect(plan.forLittle.length).toBeGreaterThanOrEqual(3);
      expect(plan.forLittle.length).toBeLessThanOrEqual(4);
      expect(plan.forLittle.every((a) => a.quiet)).toBe(true);
      expect(new Set(plan.forLittle.map((a) => a.id)).size).toBe(plan.forLittle.length);
      expect(plan.together.length).toBeGreaterThanOrEqual(1);
      expect(plan.together.length).toBeLessThanOrEqual(2);
    });
  });
  it('tránh lặp lại việc của buổi trước', () => {
    const first = pickSiblingActivities(sessions[0], 0, activities.hocQuaChoi, activities.anhEmCungLam);
    const ids = [...first.forLittle.map((a) => a.id), ...first.together.map((a) => a.id)];
    const second = pickSiblingActivities(sessions[1], 1, activities.hocQuaChoi, activities.anhEmCungLam, ids);
    expect(second.forLittle.some((a) => ids.includes(a.id))).toBe(false);
    expect(second.together.some((a) => ids.includes(a.id))).toBe(false);
  });
});

describe('theo dõi ngôn ngữ', () => {
  const log = (wordCount: number, longestSentence: number, strangerPct: number): SpeechLog => ({
    id: 's', updatedAt: 0, childId: 'minh-tri', date: '2027-01-10', wordCount, longestSentence, strangerPct,
  });
  it('3 tuổi, người lạ hiểu dưới 75% → khuyên khám thính lực và đánh giá ngôn ngữ', () => {
    const a = assessSpeech(36, log(200, 4, 50));
    expect(a.level).toBe('nen-kham');
    expect(a.messages.join(' ')).toContain('khám thính lực và đánh giá ngôn ngữ');
  });
  it('3 tuổi chưa nói câu 3 từ → khuyên khám', () => {
    expect(assessSpeech(37, log(200, 2, 80)).level).toBe('nen-kham');
  });
  it('3 tuổi đạt cả hai mốc → ổn', () => {
    expect(assessSpeech(36, log(300, 4, 75)).level).toBe('on');
  });
  it('chưa đến 3 tuổi mà chưa đạt → theo dõi, chưa khuyên khám', () => {
    const a = assessSpeech(35, log(120, 2, 50));
    expect(a.level).toBe('theo-doi');
    expect(a.messages.join(' ')).toContain('sắp tròn 3 tuổi');
  });
  it('2 tuổi nói dưới 50 từ → khuyên khám sớm', () => {
    expect(assessSpeech(30, log(20, 1, 30)).level).toBe('nen-kham');
  });
  it('chưa có ghi nhận', () => {
    expect(assessSpeech(35, undefined).level).toBe('chua-co-du-lieu');
  });
});

describe('dấu hiệu nguy hiểm', () => {
  it('co giật, khó thở → đi khám ngay', () => {
    expect(checkDanger(danger, { symptoms: ['sot', 'co-giat'] }).urgent).toBe(true);
    expect(checkDanger(danger, { symptoms: ['kho-tho'] }).reasons[0]).toContain('Khó thở');
  });
  it('sốt cao kéo dài → đi khám ngay', () => {
    expect(checkDanger(danger, { symptoms: ['sot'], tempC: 39.2, feverDays: 2 }).urgent).toBe(true);
    expect(checkDanger(danger, { symptoms: ['sot'], tempC: 40 }).urgent).toBe(true);
    expect(checkDanger(danger, { symptoms: ['sot'], tempC: 38, feverDays: 3 }).urgent).toBe(true);
  });
  it('ốm nhẹ thì không báo khẩn', () => {
    expect(checkDanger(danger, { symptoms: ['sot', 'ho', 'so-mui'], tempC: 38.2, feverDays: 1 })).toEqual({ urgent: false, reasons: [] });
  });
});

describe('nhắc khám định kỳ', () => {
  const visit = (date: string): HealthEntry => ({ id: date, updatedAt: 0, childId: 'x', date, kind: 'kham', title: 'Khám định kỳ', symptoms: [], checkup: true });
  it('6 tháng sau lần khám gần nhất', () => {
    const s = checkupStatus([visit('2026-08-01')], '2026-12-14');
    expect(s.dueDate).toBe('2027-02-01');
    expect(s.due).toBe(false);
    expect(checkupStatus([visit('2026-06-20')], '2026-12-14').due).toBe(true);
    expect(checkupStatus([visit('2026-05-01')], '2026-12-14').text).toContain('quá hạn');
  });
  it('chưa có lần khám nào thì nhắc', () => {
    expect(checkupStatus([], '2026-12-14').due).toBe(true);
  });
});

describe('sinh gợi ý hằng ngày', () => {
  const notYet = (band: string) => milestones.filter((m) => m.band === band);
  const base = (child: Child, date: string, history: DayLog[] = []) => ({
    child, date, ageMonths: calcAge(child.birthDate, date).totalMonths, growthTags: ['on'], pool,
    milestonesNotYet: notYet(child.id === 'quoc-tri' ? '5t' : '2t'), history,
  });
  const logOf = (child: Child, date: string, list: ReturnType<typeof generateSuggestions>, doneAll: boolean): DayLog => ({
    id: `${child.id}_${date}`, updatedAt: 0, childId: child.id, date, doneBlocks: [], note: {},
    suggestions: list.map((s) => ({ ...s, done: doneAll })),
  });

  it('mỗi bé 3–5 gợi ý, không trùng nhau, ổn định trong ngày', () => {
    for (const child of [quocTri, minhTri]) {
      const a = generateSuggestions(base(child, '2026-12-14'));
      expect(a.length).toBeGreaterThanOrEqual(MIN_SUGGESTIONS);
      expect(a.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
      expect(new Set(a.map((s) => s.id)).size).toBe(a.length);
      expect(generateSuggestions(base(child, '2026-12-14'))).toEqual(a);
    }
  });
  it('dựa trên mốc phát triển của đúng độ tuổi', () => {
    const a = generateSuggestions(base(minhTri, '2026-12-14'));
    const m = a.find((s) => s.source === 'moc')!;
    expect(m.id.startsWith('moc:2t-')).toBe(true);
  });
  it('dựa trên vấn đề đang theo dõi và sở thích của từng bé', () => {
    const anh = generateSuggestions({ ...base(quocTri, '2026-12-14'), lesson: { id: 't01b1', label: 'Học buổi 1' } });
    expect(anh[0]).toMatchObject({ id: 'bai-hoc:t01b1', source: 'bai-hoc' });
    const em = generateSuggestions({ ...base(minhTri, '2026-12-14'), speechGames: activities.luyenNoi });
    expect(em[0].id.startsWith('luyen-noi:')).toBe(true);
    // Gợi ý của bé này không lẫn sở thích/vấn đề của bé kia
    for (let d = 14; d < 28; d++) {
      const list = generateSuggestions(base(minhTri, `2026-12-${d}`));
      expect(list.some((s) => s.id.startsWith('st-oto') || s.id.startsWith('vd-lop1'))).toBe(false);
      const list2 = generateSuggestions(base(quocTri, `2026-12-${d}`));
      expect(list2.some((s) => s.id.startsWith('st-tulap') || s.id.startsWith('vd-noi'))).toBe(false);
    }
  });
  it('dựa trên tăng trưởng mới nhất', () => {
    const a = generateSuggestions({ ...base(minhTri, '2026-12-14'), growthTags: ['bmi-cao'] });
    expect(a.some((s) => s.id.startsWith('tt-bmi-cao'))).toBe(true);
    expect(a.some((s) => s.id.startsWith('tt-on'))).toBe(false);
    const t = pool.find((p) => p.id === 'tt-bmi-cao-nuoc')!;
    expect(isEligible(t, minhTri, 35, ['on'])).toBe(false);
  });
  it('không lặp lại việc đã làm trong 3 ngày gần đây', () => {
    const d1 = generateSuggestions(base(quocTri, '2026-12-14'));
    const history = [logOf(quocTri, '2026-12-14', d1, true)];
    const d2 = generateSuggestions(base(quocTri, '2026-12-15', history));
    expect(d2.some((s) => d1.some((x) => x.id === s.id))).toBe(false);
    history.push(logOf(quocTri, '2026-12-15', d2, true));
    const d3 = generateSuggestions(base(quocTri, '2026-12-16', history));
    expect(d3.some((s) => [...d1, ...d2].some((x) => x.id === s.id))).toBe(false);
  });
  it('việc hôm qua chưa làm: mang sang đúng 1 việc', () => {
    const d1 = generateSuggestions(base(quocTri, '2026-12-14'));
    const d2 = generateSuggestions(base(quocTri, '2026-12-15', [logOf(quocTri, '2026-12-14', d1, false)]));
    const carried = d2.filter((s) => s.carried);
    expect(carried.length).toBe(1);
    expect(d1.some((s) => s.id === carried[0].id)).toBe(true);
    expect(d2.filter((s) => d1.some((x) => x.id === s.id)).length).toBe(1);
  });
});

describe('báo cáo tuần', () => {
  it('tổng hợp việc đã làm, ngủ, vận động, việc cần chú ý', () => {
    const band = bandForAge(bands, 69);
    const log = (date: string, sleepHours: number, activeMinutes: number): DayLog => ({
      id: `quoc-tri_${date}`, updatedAt: 0, childId: 'quoc-tri', date, doneBlocks: [],
      suggestions: [
        { id: 'a', text: 'Việc A', source: 'chung', done: true },
        { id: 'b', text: 'Việc B', source: 'chung', done: false },
      ],
      note: { sleepHours, activeMinutes, screenMinutes: 30, mood: 'vui', eat: 'tot', memo: date === '2026-12-15' ? 'Tự đạp xe' : '' },
    });
    const r = buildWeeklyReport({
      childId: 'quoc-tri', weekStart: '2026-12-14', band, sessions, health: [],
      logs: [log('2026-12-14', 9, 40), log('2026-12-15', 9.5, 50), log('2026-12-13', 12, 90), log('2026-12-21', 12, 90)],
      lessons: [rec('t01b1', '2026-12-14', { toan: 'can-on' }), rec('t01b2', '2026-12-22')],
    });
    expect(r.weekEnd).toBe('2026-12-20');
    expect(r.daysLogged).toBe(2);
    expect(r.tasks).toMatchObject({ done: 2, total: 4, doneList: ['Việc A'] });
    expect(r.lessons.count).toBe(1);
    expect(r.lessons.titles.length).toBe(3);
    expect(r.lessons.needReview.length).toBe(1);
    expect(r.lessons.relearn).toEqual([]);
    expect(r.sleep.avgHours).toBe(9.3);
    expect(r.active.avgMinutes).toBe(45);
    expect(r.notes).toEqual([{ date: '2026-12-15', memo: 'Tự đạp xe' }]);
    expect(r.attention.some((a) => a.startsWith('Ngủ trung bình'))).toBe(true);
    expect(r.attention.some((a) => a.startsWith('Vận động trung bình'))).toBe(true);
    expect(r.attention.some((a) => a.includes('cần ôn lại'))).toBe(true);
  });
});
