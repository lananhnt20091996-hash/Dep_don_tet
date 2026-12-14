// Nơi app đang chạy. Bản thường là PWA tự host (Vercel/Netlify, lưu IndexedDB trên máy).
// Bản "artifact" chạy nhúng trong trang claude.ai: dữ liệu lưu theo tài khoản Claude của mẹ,
// không có service worker, không đổi được địa chỉ trang, tải file phải đi qua trang chủ.
export const IS_ARTIFACT: boolean = import.meta.env.VITE_TARGET === 'artifact';

interface ClaudeRuntime {
  use(name: string): Promise<unknown>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Lấy một khả năng của trang Claude (db, user, downloads…). Trả về null nếu không có
 * hoặc quá thời gian chờ – nơi gọi phải tự xử lý trường hợp thiếu.
 */
export async function claudeUse<T>(name: string, timeoutMs = 45000): Promise<T | null> {
  const started = Date.now();
  let runtime: ClaudeRuntime | undefined;
  while (!(runtime = (globalThis as { claude?: ClaudeRuntime }).claude)) {
    if (Date.now() - started > Math.min(timeoutMs, 15000)) return null;
    await sleep(100);
  }
  const left = Math.max(1000, timeoutMs - (Date.now() - started));
  try {
    return (await Promise.race([runtime.use(name), sleep(left).then(() => null)])) as T | null;
  } catch {
    return null;
  }
}
