// Bài học: mỗi nhiệm vụ (Tiếng Việt / Toán / Tập viết) có thử nhanh, các bước, đánh giá và ghi chú riêng.
// Ba kiểu mở: "bài hôm nay" (app soạn theo kết quả các lần trước), một buổi trong kho giáo án, hoặc sửa một lần học đã ghi.
import { useMemo, useState } from 'react';
import type { LessonRecord, PartLog, PartResult, Rating, Subject } from '../types';
import { newId, useStore } from '../state/store';
import { playActivities, sessions, siblingActivities } from '../data';
import {
  RELEARN_TIPS, RESULT_LABEL, SUBJECTS, buildTracks, logsOf, nextInTrack, partId, partStatus, pickReviewItems, planItem, todayPlan,
  type ReviewPick, type TrackItem,
} from '../engine/review';
import { pickSiblingActivities } from '../engine/sibling';
import { formatShort, formatVN, todayISO } from '../lib/date';
import { Field, Toggle2, TopBar, confirmDialog, toast } from '../components/ui';
import { ActivityItem } from './LearnScreen';
import { replace } from '../lib/router';

export const SUBJECT_LABEL: Record<Subject, string> = { 'tieng-viet': 'Tiếng Việt', toan: 'Toán', viet: 'Tập viết' };
const SUBJECT_CLASS: Record<Subject, string> = { 'tieng-viet': '', toan: 'toan', viet: 'viet' };
const RESULTS: { value: PartResult; label: string; next: string }[] = [
  { value: 'tot', label: '👍 Tốt', next: 'Bài sau sang phần kế tiếp.' },
  { value: 'can-on', label: '🔁 Cần ôn', next: 'Bài sau sang phần kế tiếp và ôn lại phần này 2–3 phút.' },
  { value: 'hoc-lai', label: '⏳ Chưa được', next: 'Bài sau học lại đúng phần này, app nhắc lại ghi chú của mẹ.' },
];
/** Mỗi lần ngồi học, một môn tối đa bấy nhiêu phần (kể cả phần bỏ qua) để con không quá tải. */
const MAX_PER_SUBJECT = 4;

const TRACKS = buildTracks(sessions);
const ITEMS = new Map<string, TrackItem>(SUBJECTS.flatMap((s) => TRACKS[s].map((t) => [t.partId, t] as const)));
const SESSIONS_BY_ID = new Map(sessions.map((s) => [s.id, s]));

export type LessonMode = { kind: 'hom-nay' } | { kind: 'buoi'; id: string } | { kind: 'sua'; id: string };
interface Draft { result?: PartResult; skipped?: boolean; note: string }

export function LessonScreen({ mode }: { mode: LessonMode }) {
  const { data, save, remove } = useStore();
  const child = data.children.find((c) => c.concernTags.includes('vao-lop-1')) ?? data.children[0];
  const little = data.children.find((c) => c.id !== child?.id);
  const editing = mode.kind === 'sua' ? data.lessons.find((l) => l.id === mode.id && !l.deleted) : undefined;
  const session = mode.kind === 'buoi' ? SESSIONS_BY_ID.get(mode.id) : undefined;

  // Trạng thái các nhiệm vụ TRƯỚC lần ngồi học này (khi sửa thì không tính chính bản ghi đang sửa).
  const records = useMemo(() => data.lessons.filter((l) => l.childId === child?.id && !l.deleted && l.id !== editing?.id), [data.lessons, child?.id, editing?.id]);
  const status = useMemo(() => partStatus(sessions, records), [records]);

  const [ids, setIds] = useState<string[]>(() => {
    if (editing) return logsOf(editing, SESSIONS_BY_ID).map((l) => l.partId).filter((id) => ITEMS.has(id));
    if (session) return session.parts.map((p) => partId(session.id, p.subject)).filter((id) => ITEMS.has(id));
    return todayPlan(sessions, records).map((p) => p.item.partId);
  });
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    const out: Record<string, Draft> = {};
    if (editing) for (const l of logsOf(editing, SESSIONS_BY_ID)) out[l.partId] = { result: l.result, skipped: l.skipped, note: l.note ?? '' };
    return out;
  });
  const [reviewed, setReviewed] = useState<Record<string, Rating>>(editing?.reviewed ?? {});
  const [note, setNote] = useState(editing?.note ?? '');
  // Mục ôn chốt một lần lúc mở bài để không nhảy khi mẹ đang chấm.
  const [picks] = useState<ReviewPick[]>(() => {
    const all = new Map(sessions.flatMap((s) => s.reviewItems.map((i) => [i.id, { item: i, session: s }] as const)));
    if (editing) {
      return Object.keys(editing.reviewed ?? {}).flatMap((itemId) => {
        const f = all.get(itemId);
        return f ? [{ ...f.item, fromSessionId: f.session.id, fromTitle: f.session.title, reason: 'can-on' as const }] : [];
      });
    }
    return pickReviewItems(sessions, records).filter((p) => !ids.includes(p.id));
  });

  if (!child) return <TopBar title="Chưa có hồ sơ bé" backTo="/hoc" />;
  if (mode.kind === 'buoi' && !session) return <TopBar title="Không tìm thấy buổi học" backTo="/hoc" />;
  if (mode.kind === 'sua' && !editing) return <TopBar title="Không tìm thấy lần học này" backTo="/hoc" />;

  const shown = ids.map((id) => ITEMS.get(id)).filter((t): t is TrackItem => !!t);
  const bySubject = SUBJECTS.map((subject) => ({ subject, items: shown.filter((t) => t.subject === subject).sort((a, b) => a.index - b.index) })).filter((g) => g.items.length > 0);
  const ordered = bySubject.flatMap((g) => g.items);
  const focus = ordered.find((t) => t.subject === 'viet') ?? ordered[0];
  const minutes = ordered.filter((t) => !drafts[t.partId]?.skipped).reduce((sum, t) => sum + t.part.minutes, 0) + (focus && mode.kind !== 'sua' ? focus.session.game.minutes : 0);
  const usedSessions = [...new Set(ordered.map((t) => t.session))];
  const materials = [...new Set(usedSessions.flatMap((s) => s.materials))];

  const recentSibling = [...records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2).flatMap((r) => r.siblingActivityIds ?? []);
  const plan = focus ? pickSiblingActivities(focus.session, sessions.indexOf(focus.session), playActivities, siblingActivities, recentSibling) : undefined;

  const setDraft = (id: string, patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [id]: { ...(d[id] ?? { note: '' }), ...patch } }));

  /** Đưa thêm phần kế tiếp (chưa qua) của một môn vào bài. */
  const addNext = (subject: Subject, quiet = false) => {
    const mine = shown.filter((t) => t.subject === subject);
    if (mine.length >= MAX_PER_SUBJECT) { if (!quiet) toast('Hôm nay môn này thế là đủ rồi, để mai học tiếp nhé'); return; }
    const last = Math.max(-1, ...mine.map((t) => t.index));
    const next = nextInTrack(TRACKS[subject], status, last + 1, new Set(ids));
    if (next) setIds((cur) => [...cur, next.partId]);
    else if (!quiet) toast('Con đã đi hết các phần của môn này 🎉');
  };

  // Con làm được ngay phép thử nhanh: chấm Tốt, ẩn các bước và đưa luôn phần kế tiếp ra để thử.
  const toggleSkip = (item: TrackItem) => {
    const on = !drafts[item.partId]?.skipped;
    setDraft(item.partId, { skipped: on, result: on ? 'tot' : undefined });
    const isLast = !shown.some((t) => t.subject === item.subject && t.index > item.index);
    if (on && isLast && mode.kind === 'hom-nay') addNext(item.subject, true);
  };

  const submit = async () => {
    const logs: PartLog[] = ordered.flatMap((t) => {
      const d = drafts[t.partId];
      return d?.result ? [{ partId: t.partId, subject: t.subject, result: d.result, skipped: d.skipped || undefined, note: d.note.trim() || undefined }] : [];
    });
    if (logs.length === 0) { toast('Mẹ chấm ít nhất một phần rồi lưu nhé'); return; }
    const today = todayISO();
    const marked: Record<string, Rating> = {};
    for (const p of picks) if (reviewed[p.id]) marked[p.id] = reviewed[p.id];
    const record: Omit<LessonRecord, 'updatedAt'> = {
      id: editing?.id ?? newId('bh'), childId: child.id,
      sessionId: session?.id ?? editing?.sessionId ?? ITEMS.get(logs[0].partId)?.session.id,
      date: editing?.date ?? today, parts: logs, reviewed: marked,
      siblingActivityIds: editing?.siblingActivityIds ?? (plan ? [...plan.forLittle.map((a) => a.id), ...plan.together.map((a) => a.id)] : undefined),
      note: note.trim() || undefined,
    };
    await save('lessons', record);
    if (!editing) {
      const log = data.days.find((d) => d.childId === child.id && d.date === today);
      if (log?.suggestions.some((s) => s.id.startsWith('bai-hoc:') && !s.done)) {
        await save('days', { ...log, suggestions: log.suggestions.map((s) => (s.id.startsWith('bai-hoc:') ? { ...s, done: true } : s)) });
      }
    }
    const again = logs.filter((l) => l.result === 'hoc-lai').length;
    toast(editing ? 'Đã cập nhật lần học' : again ? `Đã lưu. Bài sau học lại ${again} phần con chưa được` : 'Đã lưu bài hôm nay 🎉');
    replace('/hoc');
  };

  const evaluated = ordered.filter((t) => drafts[t.partId]?.result).length;
  const title = mode.kind === 'hom-nay' ? 'Bài hôm nay' : mode.kind === 'buoi' ? `Tuần ${session!.week} · Buổi ${session!.session}` : 'Sửa lần học';
  const sub = mode.kind === 'sua' ? `Ngày ${formatVN(editing!.date)}` : mode.kind === 'buoi' ? 'Kho giáo án' : `${formatVN(todayISO())} · khoảng ${minutes} phút`;

  return (
    <>
      <TopBar title={title} sub={sub} backTo="/hoc" />

      {mode.kind === 'hom-nay' && ordered.length === 0 && <div className="note ok mb">🎉 {child.nickname} đã đi hết cả ba môn trong kho giáo án. Sẵn sàng vào lớp 1!</div>}
      {mode.kind === 'hom-nay' && ordered.length > 0 && (
        <div className="note info mb">App soạn bài này từ kết quả các lần trước: phần con <b>chưa được</b> thì học lại, phần đã qua thì sang phần kế. Mỗi phần mẹ chấm và ghi chú riêng; hôm nay chỉ học 1–2 phần cũng được.</div>
      )}
      {mode.kind === 'buoi' && (
        <div className="note info mb"><b>{session!.title}</b><br />Đây là một buổi trong kho giáo án. Bài hằng ngày app tự soạn ở “Bài hôm nay”; mẹ vẫn có thể dạy và chấm ngay tại đây.</div>
      )}

      {picks.length > 0 && (
        <div className="card" style={{ background: 'var(--warn-soft)' }}>
          <h2>Ôn lại trước khi học mới (5 phút)</h2>
          <p className="small mb">{picks[0].reason === 'on-cach-quang' ? 'Ôn nhanh một nội dung cũ để con nhớ lâu.' : 'Những phần mẹ đã chấm “Cần ôn”. Ôn xong mẹ chấm lại; chưa ôn thì cứ để trống.'}</p>
          {picks.map((p) => (
            <div key={p.id} className="row" style={{ padding: '8px 0', borderTop: '1px solid #ecd9b4' }}>
              <div className="grow">
                <div>{p.text}</div>
                <div className="muted small">{SUBJECT_LABEL[p.subject]}{p.note && <> · mẹ ghi: “{p.note}”</>}</div>
              </div>
              <Toggle2 value={reviewed[p.id]} a={{ value: 'tot', label: 'Thuộc' }} b={{ value: 'can-on', label: 'Ôn tiếp' }} onChange={(v) => setReviewed({ ...reviewed, [p.id]: v })} />
            </div>
          ))}
        </div>
      )}

      {bySubject.map(({ subject, items }) => (
        <div key={subject} className="card">
          {items.map((item, n) => {
            const d = drafts[item.partId];
            const info = planItem(item, TRACKS[subject], status);
            const isSkipped = !!d?.skipped;
            const chosen = RESULTS.find((r) => r.value === d?.result);
            return (
              <div key={item.partId} className={`subject ${SUBJECT_CLASS[subject]}`} data-part={item.partId}>
                <div className="bold">
                  {SUBJECT_LABEL[subject]} · {item.part.minutes} phút
                  {info.repeat && <span className="chip warn" style={{ marginLeft: 8 }}>học lại lần {info.attempts + 1}</span>}
                  {n > 0 && !info.repeat && <span className="chip info" style={{ marginLeft: 8 }}>phần kế tiếp</span>}
                  {isSkipped && <span className="chip ok" style={{ marginLeft: 8 }}>đã bỏ qua</span>}
                </div>
                <div>{item.part.content}</div>
                {item.goal && !isSkipped && <div className="muted small">🎯 {item.goal}</div>}

                {info.last && (info.last.samePart || n === 0) && (
                  <div className="lastnote">
                    <b>{info.last.samePart ? 'Lần trước' : 'Phần trước'} ({formatShort(info.last.date)}):</b>{' '}
                    {!info.last.samePart && <>{info.last.content} – </>}{RESULT_LABEL[info.last.result]}
                    {info.last.note ? <> · mẹ ghi: “{info.last.note}”</> : <span className="muted"> · chưa có ghi chú</span>}
                  </div>
                )}
                {info.repeat && <div className="hint"><b>💡 {RELEARN_TIPS[subject]}</b></div>}

                {item.part.skipIf && (
                  <div className="quick">
                    <div><b>⚡ Thử nhanh:</b> {item.part.skipIf}</div>
                    <button className={`chipbtn mt ${isSkipped ? 'on' : ''}`} aria-pressed={isSkipped} onClick={() => toggleSkip(item)}>
                      {isSkipped ? '✓ Con làm được – đã bỏ qua (bấm để học lại)' : 'Con làm được → bỏ qua phần này'}
                    </button>
                  </div>
                )}
                {!isSkipped && (
                  <>
                    <ol className="steps">{item.part.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                    {item.part.watch && <div className="hint"><b>👀 Mẹ để ý:</b> {item.part.watch}</div>}
                    {item.part.passWhen && <div className="hint"><b>✅ Đạt khi:</b> {item.part.passWhen}</div>}
                  </>
                )}

                <div className="evaluate">
                  <div className="small bold">Mẹ đánh giá phần này</div>
                  <div className="rate3" role="group" aria-label={`Đánh giá ${SUBJECT_LABEL[subject]}`}>
                    {RESULTS.map((r) => (
                      <button key={r.value} className={d?.result === r.value ? `on ${r.value}` : ''} aria-pressed={d?.result === r.value}
                        onClick={() => setDraft(item.partId, { result: d?.result === r.value ? undefined : r.value, skipped: r.value === 'tot' ? d?.skipped : false })}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                  {chosen && <div className="muted small">{chosen.next}</div>}
                  <textarea className="partnote" rows={2} value={d?.note ?? ''} onChange={(e) => setDraft(item.partId, { note: e.target.value })}
                    aria-label={`Ghi chú ${SUBJECT_LABEL[subject]}`} placeholder="Ghi chú cho lần sau: con vướng gì, thích gì, mẹ định dạy thế nào…" />
                </div>
              </div>
            );
          })}
          {mode.kind === 'hom-nay' && drafts[items[items.length - 1].partId]?.result === 'tot' && items.length < MAX_PER_SUBJECT && (
            <button className="btn sm soft block" onClick={() => addNext(subject)}>＋ Con còn hứng thú: học thêm phần kế tiếp của {SUBJECT_LABEL[subject]}</button>
          )}
        </div>
      ))}

      {mode.kind !== 'sua' && focus && (
        <>
          <div className="card">
            <h2>{focus.session.game.theme === 'o-to' ? '🚗' : '🎨'} Trò chơi: {focus.session.game.name}</h2>
            <p className="muted small">{focus.session.game.minutes} phút · chủ đề {focus.session.game.theme === 'o-to' ? 'ô tô' : 'vẽ, tô màu'} · chơi sau khi học xong</p>
            <p className="mt">{focus.session.game.how}</p>
            <div className="section-title">Đồ dùng cho cả bài</div>
            <p>{materials.join(' · ')}</p>
          </div>

          {little && plan && (
            <details className="card">
              <summary><span>Trong lúc đó, {little.nickname} làm gì?</span></summary>
              <div className="section-title" style={{ marginTop: 0 }}>{plan.forLittle.length} việc cho em ngồi cạnh (đổi việc sau 8–10 phút)</div>
              {plan.forLittle.map((a) => <ActivityItem key={a.id} a={a} />)}
              <div className="section-title">Hai anh em làm chung</div>
              {plan.together.map((a) => <ActivityItem key={a.id} a={a} />)}
            </details>
          )}
        </>
      )}

      {ordered.length > 0 && (
        <div className="card">
          <h2>{editing ? 'Lưu thay đổi' : 'Lưu bài hôm nay'}</h2>
          <p className="muted small mb">Đã chấm {evaluated}/{ordered.length} phần. Phần chưa chấm coi như chưa học, bài sau app đưa lại.</p>
          <Field label="Ghi chú chung cả buổi (không bắt buộc)"><textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tâm trạng của con, giờ học, điều mẹ muốn nhớ…" /></Field>
          <button className="btn block" onClick={submit}>{editing ? 'Lưu thay đổi' : '✓ Lưu đánh giá và ghi chú'}</button>
          {editing && (
            <button className="btn block danger mt" onClick={async () => { if (await confirmDialog('Xóa lần học này? Các đánh giá và ghi chú của lần này sẽ mất.', 'Xóa')) { void remove('lessons', editing.id); replace('/hoc'); } }}>Xóa lần học này</button>
          )}
        </div>
      )}
    </>
  );
}
