// Giáo án một buổi học: mục tiêu, phần ôn lại, các bước, đồ dùng, trò chơi, việc cho em, chấm mức thuộc.
import { useState } from 'react';
import type { Rating, Subject } from '../types';
import { useStore } from '../state/store';
import { playActivities, sessions, siblingActivities } from '../data';
import { pickReviewItems, type ReviewPick } from '../engine/review';
import { pickSiblingActivities } from '../engine/sibling';
import { formatVN, todayISO } from '../lib/date';
import { Field, Toggle2, TopBar, confirmDialog, toast } from '../components/ui';
import { ActivityItem } from './LearnScreen';
import { replace } from '../lib/router';

const SUBJECT_LABEL: Record<Subject, string> = { 'tieng-viet': 'Tiếng Việt', toan: 'Toán', viet: 'Tập viết' };
const SUBJECT_CLASS: Record<Subject, string> = { 'tieng-viet': '', toan: 'toan', viet: 'viet' };
const SUBJECTS: Subject[] = ['tieng-viet', 'toan', 'viet'];

export function SessionScreen({ id }: { id: string }) {
  const { data, save, remove } = useStore();
  const session = sessions.find((s) => s.id === id);
  const child = data.children.find((c) => c.concernTags.includes('vao-lop-1')) ?? data.children[0];
  const little = data.children.find((c) => c.id !== child?.id);
  const records = data.lessons.filter((l) => l.childId === child?.id);
  const record = records.find((r) => r.sessionId === id);

  const [ratings, setRatings] = useState<Record<Subject, Rating>>(record?.ratings ?? { 'tieng-viet': 'tot', toan: 'tot', viet: 'tot' });
  const [reviewed, setReviewed] = useState<Record<string, Rating>>(record?.reviewed ?? {});
  const [note, setNote] = useState(record?.note ?? '');
  const [skipped, setSkipped] = useState<Subject[]>(record?.skipped ?? []);

  if (!session || !child) return <><TopBar title="Không tìm thấy buổi học" backTo="/hoc" /></>;
  const index = sessions.indexOf(session);

  // Mục ôn: buổi đã học thì hiện lại đúng các mục đã ôn hôm đó; buổi chưa học thì chọn theo quy tắc.
  const allItems = new Map(sessions.flatMap((s) => s.reviewItems.map((i) => [i.id, { item: i, session: s }] as const)));
  const picks: ReviewPick[] = record
    ? Object.keys(record.reviewed).flatMap((itemId) => {
        const f = allItems.get(itemId);
        return f ? [{ ...f.item, fromSessionId: f.session.id, fromTitle: f.session.title, reason: 'can-on' as const }] : [];
      })
    : pickReviewItems(sessions, records.filter((r) => r.sessionId !== id));

  const recentSibling = records.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2).flatMap((r) => (r.sessionId === id ? [] : r.siblingActivityIds ?? []));
  const plan = pickSiblingActivities(session, index, playActivities, siblingActivities, recentSibling);

  // Bỏ qua một phần vì con làm được ngay: ẩn các bước, chấm “Tốt” cho môn đó.
  const toggleSkip = (subject: Subject) => {
    const on = !skipped.includes(subject);
    setSkipped(on ? [...skipped, subject] : skipped.filter((x) => x !== subject));
    if (on) setRatings({ ...ratings, [subject]: 'tot' });
  };

  const submit = async () => {
    const today = todayISO();
    const reviewedFull: Record<string, Rating> = {};
    for (const p of picks) reviewedFull[p.id] = reviewed[p.id] ?? 'tot';
    await save('lessons', {
      id: session.id, childId: child.id, sessionId: session.id, date: record?.date ?? today, ratings, reviewed: reviewedFull,
      siblingActivityIds: [...plan.forLittle.map((a) => a.id), ...plan.together.map((a) => a.id)],
      skipped: skipped.length ? skipped : undefined, note: note.trim() || undefined,
    });
    const log = data.days.find((d) => d.childId === child.id && d.date === today);
    if (log?.suggestions.some((s) => s.id === `bai-hoc:${session.id}` && !s.done)) {
      await save('days', { ...log, suggestions: log.suggestions.map((s) => (s.id === `bai-hoc:${session.id}` ? { ...s, done: true } : s)) });
    }
    toast(record ? 'Đã cập nhật buổi học' : 'Đã đánh dấu buổi học xong 🎉');
    replace('/hoc');
  };

  return (
    <>
      <TopBar title={`Tuần ${session.week} · Buổi ${session.session}`} sub={`${session.minutes} phút · buổi ${index + 1}/${sessions.length}`} backTo="/hoc" />
      {record && <div className="note ok mb">✅ Đã học ngày {formatVN(record.date)}. Mẹ có thể sửa mức thuộc ở cuối trang.</div>}

      <div className="card">
        <h2>{session.title}</h2>
        <div className="section-title" style={{ marginTop: 6 }}>Mục tiêu</div>
        <ul className="steps">{session.goals.map((g) => <li key={g}>{g}</li>)}</ul>
        <div className="section-title">Đồ dùng</div>
        <p>{session.materials.join(' · ')}</p>
      </div>

      {picks.length > 0 && (
        <div className="card" style={{ background: 'var(--warn-soft)' }}>
          <h2>Ôn lại trước khi học mới (5 phút)</h2>
          <p className="small mb">{picks[0].reason === 'on-cach-quang' ? 'Ôn nhanh một nội dung cũ để con nhớ lâu.' : 'Những nội dung mẹ đã chấm “cần ôn” ở các buổi trước.'}</p>
          {picks.map((p) => (
            <div key={p.id} className="row" style={{ padding: '8px 0', borderTop: '1px solid #ecd9b4' }}>
              <div className="grow">
                <div>{p.text}</div>
                <div className="muted small">{SUBJECT_LABEL[p.subject]} · từ buổi “{p.fromTitle}”</div>
              </div>
              <Toggle2 value={reviewed[p.id] ?? 'tot'} a={{ value: 'tot', label: 'Thuộc' }} b={{ value: 'can-on', label: 'Ôn tiếp' }} onChange={(v) => setReviewed({ ...reviewed, [p.id]: v })} />
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h2>{session.game.theme === 'o-to' ? '🚗' : '🎨'} Trò chơi: {session.game.name}</h2>
        <p className="muted small">{session.game.minutes} phút · chủ đề {session.game.theme === 'o-to' ? 'ô tô' : 'vẽ, tô màu'}</p>
        <p className="mt">{session.game.how}</p>
      </div>

      <div className="card">
        <h2>Các bước dạy</h2>
        {session.parts.some((p) => p.skipIf) && (
          <p className="muted small mb">Mỗi phần mẹ cho con <b>thử nhanh</b> trước. Con làm được ngay thì bỏ qua, dành thời gian cho phần Tập viết.</p>
        )}
        {session.parts.map((p) => {
          const isSkipped = skipped.includes(p.subject);
          return (
            <div key={p.subject} className={`subject ${SUBJECT_CLASS[p.subject]}`}>
              <div className="bold">{SUBJECT_LABEL[p.subject]} · {p.minutes} phút{isSkipped && <span className="chip ok" style={{ marginLeft: 8 }}>đã bỏ qua</span>}</div>
              <div className="muted">{p.content}</div>
              {p.skipIf && (
                <div className="quick">
                  <div><b>⚡ Thử nhanh:</b> {p.skipIf}</div>
                  <button className={`chipbtn mt ${isSkipped ? 'on' : ''}`} aria-pressed={isSkipped} onClick={() => toggleSkip(p.subject)}>
                    {isSkipped ? '✓ Con làm được – đã bỏ qua (bấm để học lại)' : 'Con làm được → bỏ qua phần này'}
                  </button>
                </div>
              )}
              {!isSkipped && (
                <>
                  <ol className="steps">{p.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                  {p.watch && <div className="hint"><b>👀 Mẹ để ý:</b> {p.watch}</div>}
                  {p.passWhen && <div className="hint"><b>✅ Đạt khi:</b> {p.passWhen}</div>}
                </>
              )}
            </div>
          );
        })}
      </div>

      {little && (
        <div className="card">
          <h2>Trong lúc đó, {little.nickname} làm gì?</h2>
          <div className="section-title" style={{ marginTop: 0 }}>{plan.forLittle.length} việc cho em ngồi cạnh (đổi việc sau 8–10 phút)</div>
          {plan.forLittle.map((a) => <ActivityItem key={a.id} a={a} />)}
          <div className="section-title">Hai anh em làm chung</div>
          {plan.together.map((a) => <ActivityItem key={a.id} a={a} />)}
        </div>
      )}

      <div className="card">
        <h2>{record ? 'Mức thuộc của con' : 'Học xong – con thuộc đến đâu?'}</h2>
        {SUBJECTS.map((s) => (
          <div key={s} className="row" style={{ padding: '8px 0' }}>
            <span className="grow bold">{SUBJECT_LABEL[s]}{skipped.includes(s) && <span className="muted small"> · đã bỏ qua</span>}</span>
            <Toggle2 value={ratings[s]} a={{ value: 'tot', label: 'Tốt' }} b={{ value: 'can-on', label: 'Cần ôn' }} onChange={(v) => setRatings({ ...ratings, [s]: v })} />
          </div>
        ))}
        <p className="muted small mb">Xem dòng “Đạt khi” ở mỗi phần để chấm. Môn nào chấm “Cần ôn”, app sẽ tự đưa vào phần ôn lại của buổi sau.</p>
        <Field label="Ghi chú (không bắt buộc)"><textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Con thích phần nào, vướng chỗ nào…" /></Field>
        <button className="btn block" onClick={submit}>{record ? 'Lưu thay đổi' : '✓ Đánh dấu đã học'}</button>
        {record && (
          <button className="btn block danger mt" onClick={async () => { if (await confirmDialog('Bỏ đánh dấu đã học buổi này?', 'Bỏ đánh dấu')) { void remove('lessons', record.id); replace('/hoc'); } }}>Bỏ đánh dấu đã học</button>
        )}
      </div>
    </>
  );
}
