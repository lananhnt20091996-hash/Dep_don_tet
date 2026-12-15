// Kiểu dữ liệu dùng chung cho toàn app.

/** Mọi bản ghi lưu trữ đều có id + thời điểm sửa cuối (phục vụ đồng bộ sau này). */
export interface BaseRecord {
  id: string;
  updatedAt: number;
  deleted?: boolean;
}

export interface Child extends BaseRecord {
  name: string;
  nickname: string;
  birthDate: string; // yyyy-mm-dd
  sex: 'nam';
  color: string;
  interests: string[];
  interestTags: string[];
  concerns: string[];
  concernTags: string[];
  schoolStart?: string;
}

export interface Measurement extends BaseRecord {
  childId: string;
  date: string;
  heightCm?: number;
  weightKg?: number;
}

export type BlockType =
  | 'thuc-day' | 'an-chinh' | 'an-phu' | 'hoc' | 'van-dong' | 'choi'
  | 'doc-truyen' | 'ngu-trua' | 'di-ngu' | 'man-hinh' | 'tieng-anh' | 'truong' | 'khac';

export interface ScheduleBlock {
  id: string;
  time: string; // HH:mm
  minutes: number;
  type: BlockType;
  label: string;
  /** Chỉ dùng cho khối `truong`: số phút ngủ trưa ước tính ở trường. */
  napMinutes?: number;
  /** Chỉ dùng cho khối `truong`: số phút vận động ước tính ở trường. */
  activeMinutes?: number;
}

/** Lịch hằng ngày của một bé (id = childId). */
export interface Schedule extends BaseRecord {
  childId: string;
  bandId: string;
  /** Lịch ngày ở nhà (cuối tuần, nghỉ lễ). */
  blocks: ScheduleBlock[];
  /** Lịch ngày đi học. Không có thì dùng khung mặc định theo tuổi. */
  schoolBlocks?: ScheduleBlock[];
  /** Các thứ đi học trong tuần (0 = Chủ nhật … 6 = Thứ bảy). Mặc định thứ 2–thứ 6. */
  schoolDays?: number[];
  /** Đang nghỉ học dài ngày (hè, Tết): mọi ngày dùng lịch ở nhà. */
  schoolOff?: boolean;
  /** Đời khung giờ đã áp vào lịch này (xem migrateSchedule). Không có = đời 1. */
  templateVersion?: number;
}

/** Buổi học tiếng Anh cố định hằng tuần ở trung tâm. */
export interface EnglishClass extends BaseRecord {
  childId: string;
  weekday: number; // 0 = Chủ nhật … 6 = Thứ bảy
  start: string;
  end: string;
  place?: string;
}

export interface EnglishHomework extends BaseRecord {
  childId: string;
  date: string;
  text: string;
  due?: string;
  done: boolean;
}

export type SuggestionSource = 'bai-hoc' | 'van-de' | 'moc' | 'so-thich' | 'tang-truong' | 'anh-em' | 'chung';

export interface DaySuggestion {
  id: string;
  text: string;
  source: SuggestionSource;
  done: boolean;
  carried?: boolean;
  link?: string;
}

export interface DayNote {
  eat?: 'tot' | 'vua' | 'kem';
  mood?: 'vui' | 'binh-thuong' | 'cau';
  sleepHours?: number;
  activeMinutes?: number;
  screenMinutes?: number;
  memo?: string;
}

/** Nhật ký một ngày của một bé (id = `${childId}_${date}`). */
export interface DayLog extends BaseRecord {
  childId: string;
  date: string;
  suggestions: DaySuggestion[];
  doneBlocks: string[];
  note: DayNote;
  cheer?: string;
}

export type HealthKind = 'om' | 'thuoc' | 'kham';

export interface HealthEntry extends BaseRecord {
  childId: string;
  date: string;
  kind: HealthKind;
  title: string;
  symptoms: string[];
  tempC?: number;
  feverDays?: number;
  note?: string;
  checkup?: boolean; // lần khám định kỳ
}

export interface MilestoneStatus extends BaseRecord {
  childId: string;
  milestoneId: string;
  status: 'da-lam-duoc' | 'chua';
  date: string;
}

export interface SpeechLog extends BaseRecord {
  childId: string;
  date: string;
  wordCount: number;
  longestSentence: number; // số từ của câu dài nhất
  strangerPct: number; // % người lạ hiểu được
  note?: string;
}

export type Rating = 'tot' | 'can-on';
export type Subject = 'tieng-viet' | 'toan' | 'viet';

/** Kết quả mẹ chấm cho một nhiệm vụ: Tốt · Cần ôn (đi tiếp, ôn ngắn ở buổi sau) · Chưa được (buổi sau học lại) */
export type PartResult = Rating | 'hoc-lai';

/** Một nhiệm vụ đã dạy trong một lần ngồi học */
export interface PartLog {
  /** Mã nhiệm vụ trong kho giáo án, ví dụ "t01b2-viet" */
  partId: string;
  subject: Subject;
  result: PartResult;
  /** Con làm được ngay phép thử nhanh nên mẹ bỏ qua */
  skipped?: boolean;
  /** Ghi chú của mẹ để có hướng dạy những ngày sau */
  note?: string;
}

/** Một lần ngồi học (một ngày có thể học 1–3 môn, mỗi môn 1 hay nhiều nhiệm vụ) */
export interface LessonRecord extends BaseRecord {
  childId: string;
  /** Buổi gốc trong kho giáo án (bản ghi kiểu cũ hoặc khi mẹ mở thẳng một buổi) */
  sessionId?: string;
  date: string;
  /** Kết quả từng nhiệm vụ */
  parts?: PartLog[];
  /** Kiểu cũ: chấm theo cả buổi */
  ratings?: Record<Subject, Rating>;
  /** Kết quả các mục ôn lại được đưa vào buổi này: reviewItemId → kết quả */
  reviewed: Record<string, Rating>;
  /** Việc đã gợi ý cho em và việc chung trong buổi này */
  siblingActivityIds?: string[];
  /** Kiểu cũ: các phần đã bỏ qua */
  skipped?: Subject[];
  note?: string;
}

export interface Settings extends BaseRecord {
  pinHash?: string;
  pinSalt?: string;
  notifyEnabled: boolean;
  notifyLeadMinutes: number;
  notifyTypes: BlockType[];
  lastBackupAt?: number;
  seeded?: boolean;
}

/* ---------- Nội dung (file JSON) ---------- */

export interface CurriculumPart {
  subject: Subject;
  minutes: number;
  content: string;
  /** Phép thử nhanh ~1 phút trước khi dạy: con làm được ngay thì mẹ bỏ qua phần này */
  skipIf?: string;
  steps: string[];
  /** Dấu hiệu con đã nắm (để mẹ chấm “Tốt”) */
  passWhen?: string;
  /** Lỗi hay gặp và cách sửa */
  watch?: string;
}

export interface ReviewItem {
  id: string;
  subject: Subject;
  text: string;
}

export interface Session {
  id: string;
  week: number;
  session: number;
  title: string;
  minutes: number;
  goals: string[];
  parts: CurriculumPart[];
  materials: string[];
  game: { name: string; theme: 'o-to' | 've'; minutes: number; how: string };
  reviewItems: ReviewItem[];
}

export interface CurriculumWeek {
  week: number;
  title: string;
  focus: { tiengViet: string; toan: string; viet: string };
  sessions: Session[];
}

export interface Milestone {
  id: string;
  band: string;
  domain: string;
  text: string;
  tip: string;
}

export interface PlayActivity {
  id: string;
  name: string;
  minutes: number;
  group: string;
  quiet: boolean;
  materials: string[];
  how: string;
  safety?: string;
}

export interface SiblingActivity {
  id: string;
  name: string;
  subjects: string[];
  minutes: number;
  how: string;
}

export interface SpeechGame {
  id: string;
  name: string;
  kind: string;
  minutes: number;
  how: string;
}

export interface SuggestionTemplate {
  id: string;
  source: SuggestionSource;
  minMonths: number;
  maxMonths: number;
  requires?: { concern?: string; interest?: string; growth?: string };
  text: string;
}
