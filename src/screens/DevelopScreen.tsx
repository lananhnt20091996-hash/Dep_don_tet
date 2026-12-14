// Phát triển và tâm lý: mốc theo tuổi, theo dõi ngôn ngữ (bé nói chưa rõ), ứng xử với cảm xúc.
import { useState } from 'react';
import type { Child, SpeechLog } from '../types';
import { newId, useStore } from '../state/store';
import { emotionTopics, milestoneBandFor, milestoneBands, milestoneDomains, milestones, speechGames } from '../data';
import { calcAge, formatAge } from '../engine/age';
import { assessSpeech } from '../engine/speech';
import { hashSeed } from '../engine/suggestions';
import { formatVN, todayISO } from '../lib/date';
import { ChildTabs, Disclaimer, Field, Seg, Sheet, Toggle2, TopBar, confirmDialog, parseNumber, toast } from '../components/ui';
import { ActivityItem } from './LearnScreen';
import { go } from '../lib/router';

type Tab = 'moc' | 'ngon-ngu' | 'cam-xuc';

export function DevelopScreen({ tab, initialChild }: { tab?: string; initialChild?: string }) {
  const { data } = useStore();
  const speechChild = data.children.find((c) => c.concernTags.includes('noi-chua-ro'));
  const [childId, setChildId] = useState(
    data.children.find((c) => c.id === initialChild)?.id ?? (tab === 'ngon-ngu' ? speechChild?.id : undefined) ?? data.children[0]?.id ?? '',
  );
  const child = data.children.find((c) => c.id === childId);
  if (!child) return null;
  const tracksSpeech = child.concernTags.includes('noi-chua-ro');
  const current: Tab = tab === 'cam-xuc' ? 'cam-xuc' : tab === 'ngon-ngu' && tracksSpeech ? 'ngon-ngu' : 'moc';
  const options: { value: Tab; label: string }[] = [{ value: 'moc', label: 'Mốc phát triển' }];
  if (tracksSpeech) options.push({ value: 'ngon-ngu', label: 'Ngôn ngữ' });
  options.push({ value: 'cam-xuc', label: 'Cảm xúc' });

  return (
    <>
      <TopBar title="Phát triển" sub={`${child.name} · ${formatAge(calcAge(child.birthDate, todayISO()))}`} />
      <ChildTabs items={data.children} value={childId} onChange={setChildId} />
      <Seg small value={current} onChange={(v) => go(v === 'moc' ? '/phat-trien' : `/phat-trien/${v}`)} options={options} />
      {current === 'moc' && <Milestones key={child.id} child={child} />}
      {current === 'ngon-ngu' && <Speech child={child} />}
      {current === 'cam-xuc' && <Emotions child={child} />}
    </>
  );
}

function Milestones({ child }: { child: Child }) {
  const { data, save } = useStore();
  const today = todayISO();
  const age = calcAge(child.birthDate, today).totalMonths;
  const currentBand = milestoneBandFor(age);
  const [bandId, setBandId] = useState(currentBand.id);
  const band = milestoneBands.find((b) => b.id === bandId) ?? currentBand;
  const items = milestones.filter((m) => m.band === band.id);
  const statusOf = (id: string) => data.milestones.find((m) => m.childId === child.id && m.milestoneId === id)?.status;
  const doneCount = items.filter((m) => statusOf(m.id) === 'da-lam-duoc').length;
  const monthsToNext = band.maxMonths + 1 - age;

  return (
    <>
      <div className="card">
        <div className="row">
          <div className="grow">
            <div className="muted small bold">MỐC CỦA BÉ {band.label.toUpperCase()}</div>
            <div className="bignum">{doneCount}/{items.length} mốc</div>
          </div>
          {band.id === currentBand.id && <span className="chip ok">Tuổi hiện tại</span>}
        </div>
        <div className="progress mt"><div style={{ width: `${items.length ? (doneCount / items.length) * 100 : 0}%` }} /></div>
        <div className="chips mt">
          {milestoneBands.map((b) => (
            <button key={b.id} className={`chipbtn${b.id === band.id ? ' on' : ''}`} onClick={() => setBandId(b.id)}>{b.label.split(' ')[0]} tuổi</button>
          ))}
        </div>
        {band.id === currentBand.id && monthsToNext <= 2 && monthsToNext > 0 && (
          <p className="muted small mt">{child.nickname} sắp sang nhóm tuổi tiếp theo – mẹ có thể xem trước mốc của tuổi kế bên.</p>
        )}
      </div>

      {Object.entries(milestoneDomains).map(([domain, label]) => {
        const list = items.filter((m) => m.domain === domain);
        if (list.length === 0) return null;
        return (
          <div className="card" key={domain}>
            <h2>{label}</h2>
            <ul className="list">
              {list.map((m) => {
                const st = statusOf(m.id);
                return (
                  <li key={m.id}>
                    <div className="row wrap" style={{ justifyContent: 'space-between' }}>
                      <span style={{ flex: '1 1 100%' }}>{m.text}</span>
                      <Toggle2
                        value={st}
                        a={{ value: 'da-lam-duoc', label: 'Đã làm được' }}
                        b={{ value: 'chua', label: 'Chưa' }}
                        onChange={(v) => void save('milestones', { id: `${child.id}_${m.id}`, childId: child.id, milestoneId: m.id, status: v, date: today })}
                      />
                    </div>
                    {st !== 'da-lam-duoc' && <div className="muted small" style={{ marginTop: 4 }}>Tập cùng con: {m.tip}</div>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <p className="muted small mb">Mỗi bé có nhịp phát triển riêng. Nếu con chưa đạt nhiều mốc của tuổi, hoặc mất đi kỹ năng đã có, mẹ nên trao đổi với bác sĩ nhi.</p>
      <Disclaimer />
    </>
  );
}

function Speech({ child }: { child: Child }) {
  const { data, save, remove } = useStore();
  const [adding, setAdding] = useState(false);
  const today = todayISO();
  const age = calcAge(child.birthDate, today).totalMonths;
  const logs = data.speech.filter((s) => s.childId === child.id).sort((a, b) => b.date.localeCompare(a.date));
  const result = assessSpeech(age, logs[0]);
  const cls = result.level === 'nen-kham' ? 'danger' : result.level === 'theo-doi' ? 'warn' : result.level === 'on' ? 'ok' : 'info';
  const start = hashSeed(`${child.id}|${today}`) % speechGames.length;
  const games = [0, 5, 10].map((o) => speechGames[(start + o) % speechGames.length]);

  return (
    <>
      <div className={`note ${cls} mb`}>
        <div className="bold">{result.title}</div>
        <ul className="steps">{result.messages.map((m) => <li key={m}>{m}</li>)}</ul>
      </div>

      <div className="card">
        <h2>Ghi nhận ngôn ngữ</h2>
        {logs[0] ? (
          <div className="three">
            <div className="stat"><div className="k">Số từ</div><div className="v">~{logs[0].wordCount}</div></div>
            <div className="stat"><div className="k">Câu dài nhất</div><div className="v">{logs[0].longestSentence} từ</div></div>
            <div className="stat"><div className="k">Người lạ hiểu</div><div className="v">{logs[0].strangerPct}%</div></div>
          </div>
        ) : (
          <p className="muted">Chưa có ghi nhận nào.</p>
        )}
        <button className="btn block mt" onClick={() => setAdding(true)}>＋ Ghi nhận mới</button>
        <p className="muted small mt">Nên ghi lại 2 tuần một lần. Mốc 3 tuổi: nói câu 3 từ, người lạ hiểu khoảng 75% lời bé nói.</p>
        {logs.length > 0 && (
          <ul className="list mt">
            {logs.map((l) => (
              <li key={l.id} className="row">
                <span className="grow"><b>{formatVN(l.date)}</b><br /><span className="muted small">~{l.wordCount} từ · câu {l.longestSentence} từ · người lạ hiểu {l.strangerPct}%{l.note ? ` · ${l.note}` : ''}</span></span>
                <button className="btn sm ghost" onClick={async () => { if (await confirmDialog('Xóa ghi nhận này?')) void remove('speech', l.id); }}>Xóa</button>
              </li>
            ))}
          </ul>
        )}
        <Disclaimer />
      </div>

      <div className="card">
        <h2>Trò chơi luyện nói hôm nay</h2>
        <p className="muted small mb">Mỗi trò 3–8 phút. Nói chậm, rõ, ngang tầm mắt con; khen khi con cố gắng nói.</p>
        {games.map((g) => <ActivityItem key={g.id} a={g} />)}
        <details>
          <summary>Xem tất cả {speechGames.length} trò</summary>
          {speechGames.filter((g) => !games.includes(g)).map((g) => <ActivityItem key={g.id} a={g} />)}
        </details>
      </div>

      {adding && (
        <SpeechSheet
          child={child}
          last={logs[0]}
          onClose={() => setAdding(false)}
          onSave={async (log) => {
            await save('speech', log);
            setAdding(false);
            toast('Đã lưu ghi nhận');
          }}
        />
      )}
    </>
  );
}

const WORD_OPTIONS = [10, 20, 50, 100, 200, 300, 500];
const PCT_OPTIONS = [{ v: 25, l: 'Khoảng 25% – hiểu rất ít' }, { v: 50, l: 'Khoảng 50% – hiểu một nửa' }, { v: 75, l: 'Khoảng 75% – hiểu phần lớn' }, { v: 100, l: 'Gần như hiểu hết' }];

function SpeechSheet({ child, last, onClose, onSave }: { child: Child; last?: SpeechLog; onClose: () => void; onSave: (l: Omit<SpeechLog, 'updatedAt'>) => void }) {
  const [words, setWords] = useState(String(last?.wordCount ?? ''));
  const [sentence, setSentence] = useState(last?.longestSentence ?? 2);
  const [pct, setPct] = useState(last?.strangerPct ?? 50);
  const [note, setNote] = useState('');
  const wordCount = parseNumber(words);
  return (
    <Sheet title={`Ngôn ngữ · ${child.nickname}`} onClose={onClose}>
      <Field label="Con nói được khoảng bao nhiêu từ?" hint="Ước lượng là đủ, không cần đếm chính xác.">
        <input inputMode="numeric" value={words} placeholder="vd: 150" onChange={(e) => setWords(e.target.value)} />
      </Field>
      <div className="chips mb">
        {WORD_OPTIONS.map((n) => <button key={n} className={`chipbtn${wordCount === n ? ' on' : ''}`} onClick={() => setWords(String(n))}>~{n}</button>)}
      </div>
      <div className="field">
        <span>Câu dài nhất con tự nói có mấy từ?</span>
        <div className="chips">
          {[1, 2, 3, 4, 5].map((n) => <button key={n} className={`chipbtn${sentence === n ? ' on' : ''}`} aria-pressed={sentence === n} onClick={() => setSentence(n)}>{n === 5 ? '5 từ trở lên' : `${n} từ`}</button>)}
        </div>
      </div>
      <div className="field">
        <span>Người lạ (không sống cùng) hiểu được bao nhiêu lời con nói?</span>
        <div className="stack">
          {PCT_OPTIONS.map((o) => <button key={o.v} className={`chipbtn${pct === o.v ? ' on' : ''}`} aria-pressed={pct === o.v} style={{ textAlign: 'left', borderRadius: 14 }} onClick={() => setPct(o.v)}>{o.l}</button>)}
        </div>
      </div>
      <Field label="Ghi chú (từ mới, câu mới…)"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <button
        className="btn block"
        disabled={wordCount === undefined || wordCount < 0}
        onClick={() => onSave({ id: newId('nn'), childId: child.id, date: todayISO(), wordCount: wordCount ?? 0, longestSentence: sentence, strangerPct: pct, note: note.trim() || undefined })}
      >
        Lưu ghi nhận
      </button>
    </Sheet>
  );
}

function Emotions({ child }: { child: Child }) {
  const age = calcAge(child.birthDate, todayISO()).totalMonths;
  const topics = emotionTopics.filter((t) => age >= t.minMonths && age <= t.maxMonths);
  return (
    <>
      <p className="muted mb">Gợi ý ứng xử phù hợp với tuổi của {child.nickname}. Chạm vào từng tình huống để xem.</p>
      {topics.map((t) => (
        <details className="card" key={t.id}>
          <summary><span>{t.title}</span></summary>
          <p className="muted">{t.why}</p>
          <div className="section-title">Nên làm</div>
          <ul className="steps">{t.doList.map((x) => <li key={x}>{x}</li>)}</ul>
          <div className="section-title">Nên tránh</div>
          <ul className="steps">{t.dontList.map((x) => <li key={x}>{x}</li>)}</ul>
          <div className="section-title">Mẹ có thể nói</div>
          <ul className="steps">{t.sayThis.map((x) => <li key={x}>{x}</li>)}</ul>
        </details>
      ))}
    </>
  );
}
