// Theo dõi ngôn ngữ (Minh Trí): đánh giá theo mốc tuổi và đưa khuyến nghị.
import type { SpeechLog } from '../types';

export type SpeechLevel = 'chua-co-du-lieu' | 'on' | 'theo-doi' | 'nen-kham';

export interface SpeechAssessment {
  level: SpeechLevel;
  title: string;
  messages: string[];
}

export const STRANGER_PCT_AT_3 = 75;
export const SENTENCE_WORDS_AT_3 = 3;
export const WORDS_AT_2 = 50;

/**
 * Quy tắc:
 * - Từ 36 tháng: người lạ hiểu dưới ~75% HOẶC chưa nói câu 3 từ → khuyên khám thính lực + đánh giá ngôn ngữ.
 * - 24–35 tháng: dưới ~50 từ hoặc chưa ghép 2 từ → cũng nên khám; chưa đạt mốc 3 tuổi thì nhắc theo dõi.
 */
export function assessSpeech(ageMonths: number, latest: SpeechLog | undefined): SpeechAssessment {
  if (!latest) {
    return {
      level: 'chua-co-du-lieu',
      title: 'Chưa có ghi nhận',
      messages: ['Mẹ ghi lại số từ, câu dài nhất và mức người lạ hiểu được để app theo dõi giúp.'],
    };
  }
  const messages: string[] = [];
  const belowStranger = latest.strangerPct < STRANGER_PCT_AT_3;
  const belowSentence = latest.longestSentence < SENTENCE_WORDS_AT_3;

  if (ageMonths >= 36) {
    if (belowStranger || belowSentence) {
      if (belowStranger) messages.push(`Người lạ mới hiểu khoảng ${latest.strangerPct}% lời bé nói (mốc 3 tuổi: khoảng ${STRANGER_PCT_AT_3}%).`);
      if (belowSentence) messages.push(`Bé chưa nói được câu ${SENTENCE_WORDS_AT_3} từ.`);
      messages.push('Nên cho bé đi khám thính lực và đánh giá ngôn ngữ (bác sĩ nhi, chuyên viên âm ngữ trị liệu). Can thiệp sớm giúp bé tiến bộ nhanh hơn.');
      return { level: 'nen-kham', title: 'Nên đi khám thính lực và đánh giá ngôn ngữ', messages };
    }
    return { level: 'on', title: 'Ngôn ngữ đang đạt mốc 3 tuổi', messages: ['Tiếp tục trò chuyện, đọc truyện và chơi luyện nói mỗi ngày.'] };
  }

  if (ageMonths >= 24) {
    if (latest.wordCount < WORDS_AT_2 || latest.longestSentence < 2) {
      if (latest.wordCount < WORDS_AT_2) messages.push(`Bé nói được khoảng ${latest.wordCount} từ (mốc 2 tuổi: khoảng ${WORDS_AT_2} từ).`);
      if (latest.longestSentence < 2) messages.push('Bé chưa ghép được 2 từ.');
      messages.push('Nên cho bé đi khám thính lực và đánh giá ngôn ngữ, không cần đợi đến 3 tuổi.');
      return { level: 'nen-kham', title: 'Nên đi khám thính lực và đánh giá ngôn ngữ', messages };
    }
    if (belowStranger || belowSentence) {
      const monthsLeft = 36 - ageMonths;
      if (belowSentence) messages.push(`Bé chưa nói câu ${SENTENCE_WORDS_AT_3} từ.`);
      if (belowStranger) messages.push(`Người lạ hiểu khoảng ${latest.strangerPct}% lời bé nói.`);
      messages.push(
        monthsLeft <= 1
          ? 'Bé sắp tròn 3 tuổi. Nếu đến sinh nhật vẫn chưa đạt, mẹ nên đặt lịch khám thính lực và đánh giá ngôn ngữ.'
          : `Còn khoảng ${monthsLeft} tháng nữa đến mốc 3 tuổi. Luyện nói mỗi ngày và ghi nhận lại mỗi 2 tuần.`,
      );
      return { level: 'theo-doi', title: 'Đang theo dõi – chưa đạt mốc 3 tuổi', messages };
    }
    return { level: 'on', title: 'Ngôn ngữ đang tiến triển tốt', messages: ['Bé đã đạt các mốc của 3 tuổi. Tiếp tục trò chuyện và đọc truyện mỗi ngày.'] };
  }

  return { level: 'on', title: 'Đang ghi nhận', messages: ['Tiếp tục trò chuyện, gọi tên đồ vật và đọc truyện tranh mỗi ngày.'] };
}

export function latestSpeech(logs: SpeechLog[]): SpeechLog | undefined {
  return logs.filter((l) => !l.deleted).sort((a, b) => a.date.localeCompare(b.date))[logs.filter((l) => !l.deleted).length - 1];
}
