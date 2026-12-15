# Nhà Trí

Ứng dụng web (PWA) tiếng Việt để mẹ theo dõi, chăm sóc và dạy hai bé **Quốc Trí (Trí Anh)** và **Minh Trí (Trí Em)** mỗi ngày. Chạy tốt trên điện thoại, cài được lên màn hình chính, dùng được khi không có mạng. Dữ liệu chỉ lưu trên máy của mẹ.

## Có gì trong app

| Tab | Nội dung |
| --- | --- |
| **Hôm nay** | Mỗi bé một thẻ: tuổi (tự tính), việc đang diễn ra + lịch cả ngày, 3–5 gợi ý việc nên làm (tick được), ghi chú cuối ngày. Có nút xem trước ngày mai. |
| **Sức khỏe** | Nhập chiều cao, cân nặng; biểu đồ chuẩn WHO bé trai (chiều cao, cân nặng, BMI theo tuổi) với vùng −2SD…+2SD và đường trung vị; diễn giải bằng lời. Nhật ký ốm/sốt, thuốc, đi khám; nhắc khám định kỳ 6 tháng. Dinh dưỡng theo tuổi. *Không có mục tiêm chủng.* |
| **Phát triển** | Mốc phát triển theo tuổi (5 lĩnh vực), theo dõi ngôn ngữ của Minh Trí kèm trò chơi luyện nói, gợi ý ứng xử với cảm xúc. |
| **Học tập** | Lộ trình tiền tiểu học **linh động** cho Quốc Trí (Tiếng Việt, Toán, Tập viết – mỗi môn 60 nhiệm vụ, đi theo nhịp riêng), lịch + bài tập tiếng Anh ở trung tâm, học qua chơi cho Minh Trí. |
| **Thêm** | Lịch hằng ngày (ngày đi học / ngày ở nhà, chỉnh giờ), báo cáo tuần (xuất PDF), nhắc việc, góc thần số học, sao lưu/khôi phục, đổi mã PIN. |

An toàn: mọi lời khuyên sức khỏe kèm câu *“Thông tin tham khảo, không thay thế bác sĩ.”*; app không đưa liều thuốc; khi mẹ nhập dấu hiệu nguy hiểm (co giật, khó thở, sốt cao kéo dài…) app hiện **“Đưa bé đi khám ngay”**. Thần số học chỉ dùng để chọn lời khen và chủ đề trò chơi.

## Mở ngay trên điện thoại (không cần Vercel)

App có một bản chạy thẳng trong trang Claude (artifact) – mở link là dùng, dữ liệu lưu riêng theo tài khoản Claude của mẹ nên mở trên điện thoại hay máy tính đều thấy như nhau.

- Bản này **không** có thông báo đẩy, không cài được lên màn hình chính như PWA và cần có mạng. Nhắc giờ thì dùng **Thêm → Nhắc việc → Thêm vào Lịch điện thoại**.
- Đóng gói bản này: `npm run build:artifact` → ra đúng một file `dist-artifact/index.html`, rồi đưa file đó lên artifact “Nhà Trí” (khai báo các quyền `db`, `user`, `downloads`, `ui`).
- Khác biệt so với bản PWA nằm ở `src/platform.ts` (cờ `IS_ARTIFACT`): lưu trữ dùng `src/storage/claudedb.ts`, đường đi trang giữ trong bộ nhớ (`src/lib/router.ts`), tải file đi qua trang Claude (`src/lib/download.ts`).

## Lịch đi học và tiếng Anh

- Hai bé học mầm non **8:00–17:00, thứ 2 đến thứ 6**. Hai bé **ra khỏi nhà lúc 7:30 và ăn sáng ở trường**, nên ngày đi học không có bữa sáng ở nhà. Mỗi bé có 2 khung giờ: **ngày đi học** (thức dậy → 7:30 ra khỏi nhà → ở trường → chiều tối ở nhà) và **ngày ở nhà** (cuối tuần, nghỉ lễ). Trong **Thêm → Lịch hằng ngày** mẹ đổi được thứ đi học, sửa từng mục, hoặc bật “Đang nghỉ học dài ngày”.
- Số phút ngủ trưa và vận động ở trường là **ước tính** (sửa được khi chạm vào mục “Ở trường”), dùng để so với mục tiêu ngủ và vận động theo tuổi.
- Trí Anh học tiếng Anh **thứ 2, 3, 5 lúc 19:45–21:15** (đã nhập sẵn, sửa ở **Học tập → Tiếng Anh**). Những ngày đó app bỏ giờ học ở nhà và giờ đọc truyện trùng giờ, lùi giờ ngủ đến 21:45 (tan học 30 phút). Vì vậy bài tiền tiểu học rơi vào 4 buổi/tuần (thứ 4, 6, 7, Chủ nhật): 60 buổi sẽ đi trong khoảng 15 tuần thay vì 12.

- Khi sửa khung giờ mặc định mà muốn lịch mẹ đã lưu cũng đổi theo: tăng `SCHEDULE_TEMPLATE_VERSION` và thêm bước vào `migrateSchedule` trong `src/engine/schedule.ts` (chỉ sửa mục mặc định còn nguyên, giữ những gì mẹ đã tự chỉnh).

## Chạy trên máy tính

Cần [Node.js](https://nodejs.org) bản 20 trở lên.

```bash
npm install        # cài thư viện (chỉ lần đầu)
npm run dev        # chạy thử, mở http://localhost:5173
npm test           # chạy unit test
npm run build      # đóng gói vào thư mục dist/
npm run preview    # xem thử bản đã đóng gói (có service worker, cài được như PWA)
npm run build:artifact   # bản một file để mở trong trang Claude (dist-artifact/index.html)
```

Lần mở đầu tiên app yêu cầu tạo mã PIN 4 số. Quên mã: bấm “Quên mã PIN?” và nhập ngày sinh của Quốc Trí (01/03/2021) để đặt lại.

## Triển khai lên mạng (miễn phí)

App là trang tĩnh, không cần máy chủ. PWA và thông báo cần **https** – Vercel và Netlify đều có sẵn.

### Vercel
1. Vào <https://vercel.com>, đăng nhập bằng GitHub.
2. **Add New → Project**, chọn repo này, chọn nhánh chứa code.
3. Vercel tự nhận Vite (đã có `vercel.json`: lệnh build `npm run build`, thư mục `dist`). Bấm **Deploy**.
4. Mở địa chỉ `https://….vercel.app` trên điện thoại.

### Netlify
1. Vào <https://app.netlify.com>, **Add new site → Import an existing project**, chọn repo.
2. Cấu hình đã có trong `netlify.toml` (build `npm run build`, publish `dist`). Bấm **Deploy**.

Cách khác không cần GitHub: chạy `npm run build` rồi kéo thả thư mục `dist` vào <https://app.netlify.com/drop>.

### Cài lên màn hình chính
- **iPhone (Safari):** nút Chia sẻ → *Thêm vào Màn hình chính*.
- **Android (Chrome):** menu ⋮ → *Cài đặt ứng dụng* / *Thêm vào màn hình chính*.

Mỗi lần đẩy code mới, Vercel/Netlify tự build lại; app trên điện thoại tự cập nhật ở lần mở sau. Dữ liệu của mẹ không bị ảnh hưởng.

## Sửa nội dung (không cần biết lập trình nhiều)

Toàn bộ nội dung nằm trong `src/data/`, là file JSON – sửa chữ trong dấu ngoặc kép rồi build lại.

| File | Nội dung |
| --- | --- |
| `curriculum/tuan-01.json` … `tuan-12.json` | **Giáo án**: mỗi tuần một file, 5 buổi |
| `children.json` | Hồ sơ hai bé, số đo ban đầu, lịch tiếng Anh và các thứ đi học (chỉ dùng cho lần khởi tạo đầu tiên) |
| `milestones.json` | Mốc phát triển theo tuổi + việc tập cùng con |
| `activities.json` | Hoạt động cho Minh Trí, việc hai anh em làm chung, trò chơi luyện nói |
| `suggestions.json` | Kho gợi ý hằng ngày |
| `schedule-templates.json` | Khung giờ mặc định và mục tiêu ngủ/vận động theo tuổi |
| `emotions.json`, `nutrition.json` | Ứng xử với cảm xúc, dinh dưỡng |
| `danger-signs.json` | Danh sách triệu chứng, dấu hiệu nguy hiểm, ngưỡng sốt |
| `numerology.json` | Mô tả các số chủ đạo |
| `who/*.json` | Bảng LMS của WHO cho bé trai (không nên sửa) |

### Bài học linh động theo sức của con

Kho giáo án (12 tuần × 5 buổi × 3 môn) chỉ là **nguồn nội dung**. Bài mỗi ngày do app soạn ở **Học tập → Mở bài hôm nay**:

- Mỗi **nhiệm vụ** (một phần Tiếng Việt, Toán hoặc Tập viết) có phép thử nhanh, các bước, và ngay bên dưới là chỗ mẹ **đánh giá** (👍 Tốt · 🔁 Cần ôn · ⏳ Chưa được) cùng **ô ghi chú riêng**.
- **Tốt** → bài sau sang phần kế tiếp của môn đó. **Cần ôn** → sang phần kế tiếp và ôn lại 2–3 phút. **Chưa được** → bài sau **học lại đúng phần đó**, kèm ghi chú lần trước của mẹ và gợi ý dạy lại.
- Con làm được ngay phép thử nhanh → mẹ bấm bỏ qua, app đưa luôn **phần kế tiếp** của môn đó ra (tối đa 4 phần một môn mỗi lần). Môn nào con hay làm được ngay thì bài sau đưa sẵn 2 phần.
- Ba môn **đi theo nhịp riêng**; hôm nào chỉ học 1–2 phần cũng được, phần chưa chấm coi như chưa học.
- **Nhật ký dạy** giữ mọi đánh giá và ghi chú, bấm vào để sửa. Báo cáo tuần liệt kê từng nhiệm vụ, phần đang học lại và ghi chú của mẹ.
- Mẹ vẫn có thể mở thẳng một buổi trong kho giáo án để xem trước hoặc dạy và chấm tại đó.

Quy tắc chọn bài nằm ở `src/engine/review.ts` (có unit test trong `src/engine/engine.test.ts`).

### Sửa giáo án

Mở `src/data/curriculum/tuan-XX.json`. Mỗi buổi có dạng:

```json
{
  "id": "t01b2",
  "week": 1,
  "session": 2,
  "title": "Rà phụ âm b–m · Số liền trước, liền sau · Nét móc ngược",
  "minutes": 35,
  "goals": ["Đọc đúng âm của 9 phụ âm"],
  "parts": [
    { "subject": "tieng-viet", "minutes": 10, "content": "Rà nhanh 9 phụ âm",
      "skipIf": "Con đọc đúng âm cả 9 thẻ, mỗi thẻ dưới 3 giây.",
      "steps": ["Bước 1…", "Bước 2…"],
      "passWhen": "Đọc đúng ít nhất 8/9 thẻ.",
      "watch": "Con đọc tên chữ “bê, xê” → mẹ nói lại theo âm “bờ, cờ”." },
    { "subject": "toan", "minutes": 8, "content": "…", "skipIf": "…", "steps": ["…", "…"], "passWhen": "…" },
    { "subject": "viet", "minutes": 12, "content": "Nét móc ngược", "skipIf": "…", "steps": ["…", "…"], "passWhen": "…", "watch": "…" }
  ],
  "materials": ["Thẻ chữ", "Xe ô tô đồ chơi", "Vở ô li, bút chì"],
  "game": { "name": "Tên trò", "theme": "o-to", "minutes": 5, "how": "Cách chơi…" },
  "reviewItems": [
    { "id": "t01b2-tv", "subject": "tieng-viet", "text": "Việc ôn 2–3 phút" },
    { "id": "t01b2-toan", "subject": "toan", "text": "…" },
    { "id": "t01b2-viet", "subject": "viet", "text": "…" }
  ]
}
```

Bộ giáo án hiện tại soạn cho bé **đã thuộc mặt chữ, nhận biết số, đếm được, ghép được vài từ nhưng chưa viết được chữ viết thường** (toàn viết chữ in hoa): tuần 1 rà nhanh tìm chỗ hổng, sau đó học dấu thanh, âm ghép, vần, đọc câu; Toán đi từ so sánh, tách – gộp tới cộng trừ; **Tập viết là phần dài nhất mỗi buổi** (13 nét cơ bản → chữ thường theo nhóm nét → nối chữ, dấu thanh → tiếng, từ, tên con, câu).

Ba trường giúp mẹ theo sát và bỏ bước thừa:
- `skipIf` – phép **thử nhanh** khoảng 1 phút trước khi dạy. Con làm được ngay thì mẹ bấm “bỏ qua phần này” (app ẩn các bước, chấm “Tốt” và đưa phần kế tiếp ra). Buổi 5 (ôn tập) không có.
- `passWhen` – dấu hiệu **“Đạt khi”** để mẹ chấm Tốt / Cần ôn.
- `watch` – lỗi hay gặp và cách sửa (**“Mẹ để ý”**), luôn có ở phần Viết.

Quy tắc cần giữ (chạy `npm test` sẽ báo nếu sai):
- **Không đổi `id`** của buổi và của `reviewItems` (app dùng mã này để nhớ từng nhiệm vụ đã học, kết quả và ghi chú).
- `minutes` = tổng phút của 3 phần + trò chơi, nằm trong 30–40.
- `parts` đủ 3 môn theo thứ tự `tieng-viet`, `toan`, `viet`; mỗi phần ít nhất 2 bước, có `passWhen`; buổi 1–4 có thêm `skipIf` (phần Viết có thêm `watch`).
- Tiếng/từ cho con đọc, viết chỉ dùng âm, dấu, vần đã dạy tới buổi đó.
- `game.theme` là `"o-to"` hoặc `"ve"`; mỗi tuần có cả hai.
- `reviewItems[].text` là việc sẽ hiện ở buổi sau khi mẹ chấm môn đó “Cần ôn”.

Sau khi sửa: `npm test && npm run build`, rồi đẩy lên GitHub (Vercel/Netlify tự cập nhật).

## Cấu trúc code

```
src/
  data/        Nội dung JSON + index.ts (nơi duy nhất nạp JSON)
  engine/      Bộ quy tắc thuần, có unit test (engine.test.ts)
    age.ts          tính tuổi (năm + tháng)
    who.ts          tra bảng WHO, z-score, phân vùng, tụt kênh, diễn giải
    schedule.ts     lịch theo tuổi (ngày đi học / ngày ở nhà), ghép buổi tiếng Anh, kiểm tra mục tiêu ngủ/vận động
    suggestions.ts  sinh 3–5 gợi ý mỗi ngày, tránh lặp
    review.ts       buổi kế tiếp, chọn nội dung cần ôn
    sibling.ts      việc cho em khi mẹ dạy anh
    speech.ts       quy tắc theo dõi ngôn ngữ
    danger.ts       dấu hiệu nguy hiểm
    health.ts       nhắc khám định kỳ
    numerology.ts   số chủ đạo
    report.ts       báo cáo tuần
  storage/     Lớp lưu trữ: IndexedDB, lưu theo tài khoản Claude (claudedb.ts), sao lưu JSON, khung đồng bộ cloud
  state/       Trạng thái app (React context) và các phép ghép dữ liệu
  screens/     Các màn hình
  components/  Thành phần dùng chung, biểu đồ tăng trưởng
  lib/         Ngày tháng, định tuyến, PIN, thông báo, .ics, PDF
  platform.ts  Cờ IS_ARTIFACT: bản PWA hay bản chạy trong trang Claude
```

### Bộ quy tắc gợi ý (tóm tắt)
Mỗi ngày, mỗi bé nhận tối đa 5 việc, theo thứ tự ưu tiên:
1. Việc cụ thể của vấn đề đang theo dõi: buổi học kế tiếp (Quốc Trí, trừ ngày đi tiếng Anh), bài tập tiếng Anh chưa làm, trò chơi luyện nói (Minh Trí).
2. Một việc hôm qua chưa làm (mang sang đúng 1 việc).
3. Một việc tập theo mốc phát triển của tuổi mà bé chưa đạt.
4. Xoay vòng theo ngày giữa: vấn đề đang theo dõi, sở thích, tăng trưởng (dựa trên z-score mới nhất), anh em, nếp sinh hoạt.

Việc đã làm trong 3 ngày gần đây không được gợi ý lại. Thần số học không tham gia vào bộ quy tắc này.

### Tăng trưởng WHO
- Số liệu: WHO Child Growth Standards 2006 (0–60 tháng) và WHO Growth Reference 2007 (61–228 tháng), tham số LMS theo tháng, nhúng trong `src/data/who/`. Cân nặng theo tuổi của WHO chỉ có đến 10 tuổi.
- z-score tính theo công thức LMS; trong ±1SD: “trong khoảng bình thường”; ±1SD đến ±2SD: “hơi thấp/cao hơn trung bình”; ngoài ±2SD hoặc tụt kênh (z giảm từ 1,0 so với lần đo cách ít nhất 60 ngày): “nên hỏi bác sĩ”.

## Dữ liệu, sao lưu, đồng bộ

- **Bản trong trang Claude:** dữ liệu lưu theo tài khoản Claude (mỗi bản ghi một tài liệu trong vùng riêng của người dùng), không mất khi đổi máy. Vẫn nên thỉnh thoảng tạo file sao lưu.
- **Bản PWA:** dữ liệu lưu trong **IndexedDB** của trình duyệt trên máy. Xóa dữ liệu trình duyệt hoặc gỡ app sẽ mất dữ liệu → vào **Thêm → Sao lưu & khôi phục** để tạo file JSON định kỳ (nên mỗi tuần) và cất vào Zalo/Drive/iCloud.
- Mã PIN chỉ là khóa màn hình, không mã hóa dữ liệu.
- **Đồng bộ cloud sau này:** mọi bản ghi đều có `id`, `updatedAt` và xóa mềm (`deleted`). Chỉ cần viết một lớp theo giao diện `CloudSync` trong `src/storage/types.ts` (hai hàm `push`, `pull`) cho Supabase hoặc Firebase rồi gọi `syncOnce()` trong `src/storage/sync.ts`; phần còn lại của app không phải đổi. Quy tắc gộp: bản sửa sau cùng thắng.

## Nhắc việc

- **Thông báo trong app** (Thêm → Nhắc việc): dùng thông báo cục bộ của trình duyệt. Trình duyệt chỉ cho hẹn giờ khi app đang mở hoặc vừa chuyển sang app khác, nên không nhắc được khi app đã đóng hẳn. Trên iPhone cần cài app lên màn hình chính (iOS 16.4 trở lên).
- **Thêm vào Lịch điện thoại**: tải file `.ics` của từng bé, mở bằng app Lịch – nhắc theo đúng ngày đi học, ngày ở nhà và ngày có tiếng Anh, kể cả khi Nhà Trí đang đóng.
- Muốn có Web Push thật (nhắc khi app đóng) cần thêm một máy chủ gửi push (ví dụ Supabase Edge Functions + khóa VAPID); khung service worker đã sẵn.

## Giới hạn hiện tại

- Chỉ có bảng WHO cho bé trai.
- Xuất PDF là ảnh chụp báo cáo (chữ không bôi chọn được).
- Mốc phát triển, dinh dưỡng, gợi ý cảm xúc là nội dung tham khảo phổ thông, không thay cho đánh giá của bác sĩ hay chuyên viên.
