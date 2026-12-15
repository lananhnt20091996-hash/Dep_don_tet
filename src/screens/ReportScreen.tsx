// Báo cáo tuần cho từng bé + xuất PDF.
import { useRef, useState } from 'react';
import type { Child } from '../types';
import { useStore } from '../state/store';
import { bandOf, growthOf } from '../state/selectors';
import { sessions } from '../data';
import { buildWeeklyReport } from '../engine/report';
import { curriculumProgress } from '../engine/review';
import { assessSpeech } from '../engine/speech';
import { checkupStatus } from '../engine/health';
import { calcAge, formatAge } from '../engine/age';
import { ADVICE_LABEL } from '../engine/who';
import { addDays, formatShort, formatVN, startOfWeek, todayISO } from '../lib/date';
import { ChildTabs, TopBar, formatNumber, toast } from '../components/ui';
import { elementToPdf } from '../lib/pdf';
import { lastSaveProblem, saveFile } from '../lib/download';
import { IS_ARTIFACT } from '../platform';
import { HEALTH_DISCLAIMER } from '../data';

const EAT_LABEL: Record<string, string> = { tot: 'ăn tốt', vua: 'ăn vừa', kem: 'ăn kém' };
const MOOD_LABEL: Record<string, string> = { vui: 'vui', 'binh-thuong': 'bình thường', cau: 'hay cáu' };

function extraAttention(data: ReturnType<typeof useStore>['data'], child: Child, today: string): string[] {
  const out: string[] = [];
  const growth = growthOf(data, child);
  if (growth && growth.advice !== 'binh-thuong') {
    out.push(`Tăng trưởng: ${ADVICE_LABEL[growth.advice].toLowerCase()} – ${growth.results.filter((r) => r.advice !== 'binh-thuong').map((r) => r.text).join(' ')}`);
  }
  if (child.concernTags.includes('noi-chua-ro')) {
    const logs = data.speech.filter((s) => s.childId === child.id).sort((a, b) => b.date.localeCompare(a.date));
    const sp = assessSpeech(calcAge(child.birthDate, today).totalMonths, logs[0]);
    if (sp.level !== 'on') out.push(`Ngôn ngữ: ${sp.title}. ${sp.messages[sp.messages.length - 1]}`);
  }
  const checkup = checkupStatus(data.health.filter((h) => h.childId === child.id), today);
  if (checkup.due) out.push(checkup.text);
  return out;
}

export function ReportScreen() {
  const { data } = useStore();
  const today = todayISO();
  const [childId, setChildId] = useState(data.children[0]?.id ?? '');
  const [weekStart, setWeekStart] = useState(startOfWeek(today));
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const child = data.children.find((c) => c.id === childId);
  if (!child) return null;

  const report = buildWeeklyReport({
    childId: child.id, weekStart, logs: data.days, lessons: data.lessons, sessions, health: data.health,
    band: bandOf(child, weekStart), extraAttention: extraAttention(data, child, today),
  });
  const preschool = child.concernTags.includes('vao-lop-1');
  const progress = curriculumProgress(sessions, data.lessons.filter((l) => l.childId === child.id));
  const isThisWeek = weekStart === startOfWeek(today);
  const counts = (m: Record<string, number>, labels: Record<string, string>) =>
    Object.entries(m).map(([k, n]) => `${n} ngày ${labels[k] ?? k}`).join(', ') || 'chưa ghi';

  const exportPdf = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      const blob = await elementToPdf(ref.current);
      const result = await saveFile(`bao-cao-tuan-${child.id}-${weekStart}.pdf`, blob);
      if (result === 'da-luu') toast('Đã tạo file PDF');
      else if (result === 'khong-luu-duoc') toast(lastSaveProblem);
    } catch (e) {
      console.error(e);
      toast(IS_ARTIFACT ? 'Chưa tạo được PDF – mẹ thử lại nhé' : 'Chưa tạo được PDF – mẹ thử nút In nhé');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <TopBar title="Báo cáo tuần" backTo="/them" />
      <div className="no-print">
        <ChildTabs items={data.children} value={childId} onChange={setChildId} />
        <div className="row mb">
          <button className="btn sm ghost" onClick={() => setWeekStart(addDays(weekStart, -7))}>‹ Tuần trước</button>
          <div className="grow center bold">{formatShort(report.weekStart)} – {formatVN(report.weekEnd)}</div>
          <button className="btn sm ghost" disabled={isThisWeek} onClick={() => setWeekStart(addDays(weekStart, 7))}>Tuần sau ›</button>
        </div>
      </div>

      <div className="report" ref={ref}>
        <h2>Báo cáo tuần – {child.name} ({child.nickname})</h2>
        <p style={{ color: '#666' }}>Tuần {formatVN(report.weekStart)} – {formatVN(report.weekEnd)} · {formatAge(calcAge(child.birthDate, report.weekEnd <= today ? report.weekEnd : today))} · có ghi chú {report.daysLogged}/7 ngày</p>

        <h3>Việc đã làm</h3>
        <p>Hoàn thành <b>{report.tasks.done}/{report.tasks.total}</b> việc được gợi ý.</p>
        {report.tasks.doneList.length > 0 && <ul>{report.tasks.doneList.map((t) => <li key={t}>{t}</li>)}</ul>}

        <h3>Tiến độ học</h3>
        {preschool ? (
          <>
            <p>Tuần này học <b>{report.lessons.count}</b> lần, dạy {report.lessons.titles.length} nhiệm vụ · tổng tiến độ {progress.done}/{progress.total} nhiệm vụ ({progress.percent}%).</p>
            {report.lessons.titles.length > 0 && <ul>{report.lessons.titles.map((t) => <li key={t}>{t}</li>)}</ul>}
            {report.lessons.relearn.length > 0 && (
              <>
                <p><b>Chưa được, đang học lại:</b></p>
                <ul>{report.lessons.relearn.map((t) => <li key={t}>{t}</li>)}</ul>
              </>
            )}
            {report.lessons.notes.length > 0 && (
              <>
                <p><b>Ghi chú của mẹ khi dạy:</b></p>
                <ul>{report.lessons.notes.map((t, i) => <li key={i}>{t}</li>)}</ul>
              </>
            )}
            {report.lessons.needReview.length > 0 && (
              <>
                <p><b>Cần ôn lại:</b></p>
                <ul>{report.lessons.needReview.map((t) => <li key={t}>{t}</li>)}</ul>
              </>
            )}
          </>
        ) : (
          <p>Học qua chơi 5–10 phút mỗi ngày; xem các việc đã làm ở trên.</p>
        )}

        <h3>Ngủ, vận động, màn hình</h3>
        <table>
          <tbody>
            <tr><td>Ngủ trung bình (mục tiêu {report.sleep.target[0]}–{report.sleep.target[1]} giờ)</td><td>{report.sleep.avgHours !== null ? `${formatNumber(report.sleep.avgHours)} giờ` : 'chưa ghi'}</td></tr>
            <tr><td>Vận động trung bình (mục tiêu từ {report.active.target} phút)</td><td>{report.active.avgMinutes !== null ? `${Math.round(report.active.avgMinutes)} phút` : 'chưa ghi'}</td></tr>
            <tr><td>Màn hình trung bình (dưới {report.screen.max} phút)</td><td>{report.screen.avgMinutes !== null ? `${Math.round(report.screen.avgMinutes)} phút` : 'chưa ghi'}</td></tr>
            <tr><td>Ăn</td><td>{counts(report.eat, EAT_LABEL)}</td></tr>
            <tr><td>Tâm trạng</td><td>{counts(report.mood, MOOD_LABEL)}</td></tr>
          </tbody>
        </table>

        {report.health.length > 0 && (
          <>
            <h3>Sức khỏe trong tuần</h3>
            <ul>{report.health.map((h) => <li key={h.id}>{formatShort(h.date)}: {h.title}{h.note ? ` – ${h.note}` : ''}</li>)}</ul>
          </>
        )}

        <h3>Ghi chú của mẹ</h3>
        {report.notes.length === 0 ? <p>Chưa có ghi chú.</p> : <ul>{report.notes.map((n) => <li key={n.date}><b>{formatShort(n.date)}:</b> {n.memo}</li>)}</ul>}

        <h3>Việc cần chú ý tuần tới</h3>
        {report.attention.length === 0 ? <p>Không có gì đặc biệt – cứ giữ nếp như tuần này.</p> : <ul>{report.attention.map((a) => <li key={a}>{a}</li>)}</ul>}

        <p style={{ color: '#777', fontSize: '0.8rem', marginTop: 14 }}>{HEALTH_DISCLAIMER} · Nhà Trí · lập ngày {formatVN(today)}</p>
      </div>

      <div className="row mt no-print">
        <button className="btn grow" disabled={busy} onClick={exportPdf}>{busy ? 'Đang tạo PDF…' : '⬇ Xuất PDF'}</button>
        {!IS_ARTIFACT && <button className="btn ghost" onClick={() => window.print()}>In</button>}
      </div>
    </>
  );
}
