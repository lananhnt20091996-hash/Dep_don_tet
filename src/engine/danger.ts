// Phát hiện dấu hiệu nguy hiểm trong nhật ký sức khỏe mẹ nhập. Không bao giờ đưa liều thuốc.

export interface DangerConfig {
  trieuChung: { id: string; ten: string; nguyHiem: boolean }[];
  sot: { nhietDoRatCao: number; nhietDoCao: number; soNgayCaoKeoDai: number; soNgayKeoDai: number };
}

export interface DangerInput {
  symptoms: string[];
  tempC?: number;
  feverDays?: number;
}

export interface DangerResult {
  urgent: boolean;
  reasons: string[];
}

export function checkDanger(config: DangerConfig, input: DangerInput): DangerResult {
  const reasons: string[] = [];
  for (const id of input.symptoms) {
    const s = config.trieuChung.find((t) => t.id === id);
    if (s?.nguyHiem) reasons.push(s.ten);
  }
  const { nhietDoRatCao, nhietDoCao, soNgayCaoKeoDai, soNgayKeoDai } = config.sot;
  const t = input.tempC;
  const days = input.feverDays ?? 0;
  const fmt = (n: number) => String(n).replace('.', ',');
  if (t !== undefined && t >= nhietDoRatCao) {
    reasons.push(`Sốt rất cao (${fmt(t)}°C)`);
  } else if (t !== undefined && t >= nhietDoCao && days >= soNgayCaoKeoDai) {
    reasons.push(`Sốt cao ${fmt(t)}°C kéo dài ${days} ngày`);
  }
  if (days >= soNgayKeoDai && !reasons.some((r) => r.startsWith('Sốt cao'))) {
    reasons.push(`Sốt kéo dài ${days} ngày`);
  }
  return { urgent: reasons.length > 0, reasons };
}
