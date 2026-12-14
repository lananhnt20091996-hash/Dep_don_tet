// Tab "Thêm": các phần ít dùng hằng ngày.
import { TopBar } from '../components/ui';
import { go } from '../lib/router';
import { useStore } from '../state/store';

const ITEMS = [
  { path: '/them/lich', icon: '🗓️', title: 'Lịch hằng ngày', sub: 'Khung giờ theo tuổi, chỉnh giờ' },
  { path: '/them/bao-cao', icon: '📊', title: 'Báo cáo tuần', sub: 'Tổng kết từng bé, xuất PDF' },
  { path: '/them/nhac-viec', icon: '🔔', title: 'Nhắc việc', sub: 'Thông báo trên điện thoại' },
  { path: '/them/than-so', icon: '✨', title: 'Góc thần số học', sub: 'Tham khảo cho vui' },
  { path: '/them/sao-luu', icon: '💾', title: 'Sao lưu & khôi phục', sub: 'Lưu dữ liệu ra file JSON' },
  { path: '/them/cai-dat', icon: '🔒', title: 'Mã PIN & giới thiệu', sub: 'Đổi mã PIN, thông tin app' },
];

export function More() {
  const { volatile } = useStore();
  return (
    <>
      <TopBar title="Thêm" />
      {volatile && (
        <div className="note danger mb">Trình duyệt đang chặn lưu dữ liệu (chế độ riêng tư). Dữ liệu sẽ mất khi đóng app – hãy mở bằng trình duyệt thường.</div>
      )}
      <div className="card menu">
        {ITEMS.map((i) => (
          <button key={i.path} onClick={() => go(i.path)}>
            <span className="ic" aria-hidden>{i.icon}</span>
            <span className="grow">
              <span className="bold">{i.title}</span>
              <br />
              <span className="muted small">{i.sub}</span>
            </span>
            <span className="chev" aria-hidden>›</span>
          </button>
        ))}
      </div>
    </>
  );
}
