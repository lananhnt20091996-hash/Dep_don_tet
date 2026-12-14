// Nơi duy nhất nạp các file nội dung JSON. Component không đọc JSON trực tiếp.
import type {
  CurriculumWeek, Milestone, PlayActivity, Session, SiblingActivity, SpeechGame, SuggestionTemplate,
} from '../types';
import type { LmsRow, WhoTables } from '../engine/who';
import type { ScheduleBand } from '../engine/schedule';
import type { DangerConfig } from '../engine/danger';
import childrenJson from './children.json';
import milestonesJson from './milestones.json';
import activitiesJson from './activities.json';
import suggestionsJson from './suggestions.json';
import emotionsJson from './emotions.json';
import nutritionJson from './nutrition.json';
import numerologyJson from './numerology.json';
import scheduleJson from './schedule-templates.json';
import dangerJson from './danger-signs.json';
import hfa from './who/be-trai-chieu-cao.json';
import wfa from './who/be-trai-can-nang.json';
import bfa from './who/be-trai-bmi.json';

const weekModules = import.meta.glob<CurriculumWeek>('./curriculum/tuan-*.json', { eager: true, import: 'default' });

export const curriculumWeeks: CurriculumWeek[] = Object.values(weekModules).sort((a, b) => a.week - b.week);
export const sessions: Session[] = curriculumWeeks.flatMap((w) => [...w.sessions].sort((a, b) => a.session - b.session));

export const seed = childrenJson;

export const whoTables: WhoTables = {
  chieuCao: hfa.duLieu as LmsRow[],
  canNang: wfa.duLieu as LmsRow[],
  bmi: bfa.duLieu as LmsRow[],
};
export const whoSource: string = hfa.nguon;

export const milestoneDomains = milestonesJson.domains as Record<string, string>;
export const milestoneBands = milestonesJson.bands;
export const milestones = milestonesJson.items as Milestone[];

export const playActivities = activitiesJson.hocQuaChoi as PlayActivity[];
export const siblingActivities = activitiesJson.anhEmCungLam as SiblingActivity[];
export const speechGames = activitiesJson.luyenNoi as SpeechGame[];

export const suggestionPool = suggestionsJson.items as SuggestionTemplate[];
export const emotionTopics = emotionsJson.topics;
export const nutrition = nutritionJson;
export const numerology = numerologyJson as {
  canhBao: string;
  so: Record<string, { ten: string; moTa: string; tuKhoa: string[]; dongVien: string[]; chuDeTroChoi: string[] }>;
};
export const scheduleTypes = scheduleJson.types as Record<string, { label: string; icon: string }>;
export const scheduleBands = scheduleJson.bands as unknown as ScheduleBand[];
export const dangerConfig = dangerJson as DangerConfig & { loiNhac: string; khanCap: string };

export const HEALTH_DISCLAIMER = 'Thông tin tham khảo, không thay thế bác sĩ.';

export function milestoneBandFor(ageMonths: number) {
  return (
    milestoneBands.find((b) => ageMonths >= b.minMonths && ageMonths <= b.maxMonths) ??
    (ageMonths < milestoneBands[0].minMonths ? milestoneBands[0] : milestoneBands[milestoneBands.length - 1])
  );
}
