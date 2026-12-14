// Số chủ đạo (thần số học) – chỉ để tham khảo cho vui.
// Quy tắc: cộng tất cả chữ số của ngày sinh, rút gọn đến khi còn 1 chữ số, giữ nguyên 11, 22, 33.

const MASTER = new Set([11, 22, 33]);

export function lifePathNumber(birthIso: string): number {
  let n = birthIso.replace(/\D/g, '').split('').reduce((s, c) => s + Number(c), 0);
  while (n > 9 && !MASTER.has(n)) {
    n = String(n).split('').reduce((s, c) => s + Number(c), 0);
  }
  return n;
}

/**
 * Chọn lời động viên theo số chủ đạo. Đây là chỗ DUY NHẤT (cùng với chủ đề trò chơi)
 * thần số học được dùng – không bao giờ dùng cho sức khỏe, dinh dưỡng, giấc ngủ.
 */
export function pickCheer(cheers: string[], seed: number): string | undefined {
  if (cheers.length === 0) return undefined;
  return cheers[Math.abs(seed) % cheers.length];
}
