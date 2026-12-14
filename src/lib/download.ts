// Tải file về máy hoặc mở bảng chia sẻ của điện thoại.
import { IS_ARTIFACT, claudeUse } from '../platform';

export type SaveResult = 'da-luu' | 'huy' | 'khong-luu-duoc';

interface ClaudeDownloads {
  save(req: { filename: string; data: Blob }): Promise<{ status: string }>;
}

/** Câu báo cho mẹ khi không lưu được file. */
export let lastSaveProblem = '';

async function saveViaClaude(filename: string, content: Blob): Promise<SaveResult> {
  const downloads = await claudeUse<ClaudeDownloads>('downloads', 8000);
  if (!downloads) {
    lastSaveProblem = 'Chỗ này chưa tải file được. Mẹ mở trang bằng trình duyệt (Chrome, Safari) rồi thử lại.';
    return 'khong-luu-duoc';
  }
  try {
    await downloads.save({ filename, data: content });
    return 'da-luu';
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'declined') return 'huy';
    lastSaveProblem =
      code === 'host_unavailable'
        ? 'App Claude trên máy này không lưu được file. Mẹ mở trang bằng trình duyệt (Chrome, Safari) rồi thử lại.'
        : code === 'rate_limited'
          ? 'Đang có một lần tải khác chưa xong. Mẹ đợi một chút rồi bấm lại.'
          : 'Chưa lưu được file. Mẹ thử lại sau nhé.';
    return 'khong-luu-duoc';
  }
}

export async function saveFile(filename: string, content: Blob): Promise<SaveResult> {
  if (IS_ARTIFACT) return saveViaClaude(filename, content);
  const file = new File([content], filename, { type: content.type });
  try {
    if (navigator.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: filename });
      return 'da-luu';
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'huy';
  }
  const url = URL.createObjectURL(content);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'da-luu';
}
