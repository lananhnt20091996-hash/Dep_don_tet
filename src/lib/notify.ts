// Thông báo nhắc việc cục bộ. Trình duyệt chỉ cho phép hẹn giờ khi app đang mở (kể cả đang chạy nền);
// muốn nhắc khi app đã đóng hẳn thì dùng "Thêm vào Lịch điện thoại" (file .ics) hoặc bổ sung Web Push (xem README).
import type { BlockType, ScheduleBlock } from '../types';
import { timeToMinutes } from './date';

export function notifySupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function notifyPermission(): NotificationPermission | 'unsupported' {
  return notifySupported() ? Notification.permission : 'unsupported';
}

export async function requestNotify(): Promise<boolean> {
  if (!notifySupported()) return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}

export async function showNotification(title: string, body: string, tag: string): Promise<boolean> {
  if (!notifySupported() || Notification.permission !== 'granted') return false;
  const options: NotificationOptions = { body, tag, icon: 'icon-192.png', badge: 'icon-192.png', lang: 'vi' };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, options);
      return true;
    }
  } catch {
    /* thử cách thường bên dưới */
  }
  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export interface DueReminder {
  key: string;
  title: string;
  body: string;
}

/**
 * Tìm các mục lịch đến giờ nhắc: (giờ bắt đầu − số phút báo trước) rơi vào khoảng (lastMin, nowMin].
 * Hàm thuần để dễ test.
 */
export function dueReminders(
  entries: { childName: string; childId: string; blocks: ScheduleBlock[] }[],
  date: string,
  lastMin: number,
  nowMin: number,
  leadMinutes: number,
  types: BlockType[],
): DueReminder[] {
  const out: DueReminder[] = [];
  for (const e of entries) {
    for (const b of e.blocks) {
      if (!types.includes(b.type)) continue;
      const at = timeToMinutes(b.time) - leadMinutes;
      if (at > lastMin && at <= nowMin) {
        out.push({
          key: `${date}|${e.childId}|${b.id}`,
          title: `${e.childName} · ${b.time}`,
          body: leadMinutes > 0 ? `${leadMinutes} phút nữa: ${b.label}` : b.label,
        });
      }
    }
  }
  return out;
}
