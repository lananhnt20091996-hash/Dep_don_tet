// Xuất một vùng giao diện ra file PDF khổ A4 (chụp thành ảnh nên giữ nguyên chữ tiếng Việt có dấu).
// Thư viện chỉ được tải khi mẹ bấm "Xuất PDF".

/** Bề rộng dựng báo cáo trước khi chụp, để chữ trên giấy A4 có cỡ vừa phải dù đang xem trên điện thoại. */
const RENDER_WIDTH = 720;

/** Tìm hàng trắng gần nhất phía trên `target` để không cắt ngang dòng chữ khi sang trang. */
function safeCut(ctx: CanvasRenderingContext2D, width: number, target: number, minY: number): number {
  for (let y = target; y > minY; y--) {
    const row = ctx.getImageData(0, y, width, 1).data;
    let blank = true;
    for (let i = 0; i < row.length; i += 16) {
      if (row[i] < 245 || row[i + 1] < 245 || row[i + 2] < 245) {
        blank = false;
        break;
      }
    }
    if (blank) return y;
  }
  return target;
}

export async function elementToPdf(el: HTMLElement): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const canvas = await html2canvas(el, {
    scale: 2,
    backgroundColor: '#ffffff',
    windowWidth: RENDER_WIDTH + 40,
    onclone: (_doc, clone) => {
      clone.style.width = `${RENDER_WIDTH}px`;
      clone.style.borderRadius = '0';
    },
  });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const margin = 10;
  const pageW = pdf.internal.pageSize.getWidth() - margin * 2;
  const pageH = pdf.internal.pageSize.getHeight() - margin * 2;
  const pxPerMm = canvas.width / pageW;
  const slicePx = Math.floor(pageH * pxPerMm);
  let y = 0;
  let page = 0;
  while (y < canvas.height) {
    let end = Math.min(y + slicePx, canvas.height);
    if (end < canvas.height) end = safeCut(ctx, canvas.width, end, y + Math.floor(slicePx * 0.6));
    const h = end - y;
    const part = document.createElement('canvas');
    part.width = canvas.width;
    part.height = h;
    part.getContext('2d')!.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (page > 0) pdf.addPage();
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, pageW, h / pxPerMm);
    y = end;
    page++;
  }
  return pdf.output('blob');
}
