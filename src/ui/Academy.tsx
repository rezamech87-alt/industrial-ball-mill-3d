import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Eye, X } from 'lucide-react';
import { fmt, l } from '../i18n';
import { engine, useStore } from '../store/store';
import { applyView } from '../store/actions';
import { LESSONS, type Lesson } from '../content/lessons';
import { DRIVES } from './text';
import { Button, Note, Section, useT } from './kit';

const KEY = 'mill-lessons';
const read = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
export function Academy() {
  const t = useT(), id = useStore((s) => s.lesson), [done, setDone] = useState(read);
  const i = LESSONS.findIndex((x) => x.id === id), lesson = LESSONS[i], open = (x: Lesson | undefined) => { useStore.getState().set({ lesson: x?.id ?? null }); if (x) show(x); };
  const finish = (x: string) => setDone((d) => { const n = d.includes(x) ? d : [...d, x]; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* storage may be blocked */ } return n; });
  if (lesson) return <LessonPage key={lesson.id} x={lesson} nr={i} onClose={() => open(undefined)} onGo={(k) => open(LESSONS[k])} onDone={() => finish(lesson.id)} />;
  return <><p className="px-3 pt-3 text-mute">{t(l(`${LESSONS.length} short lessons. Each opens the matching 3D view. Quiz solved: ${done.length} of ${LESSONS.length}.`, `${LESSONS.length} kurze Lektionen. Jede öffnet die passende 3D-Ansicht. Quiz gelöst: ${done.length} von ${LESSONS.length}.`))}</p>
    <ol className="p-2">{LESSONS.map((x, k) => <li key={x.id}><button type="button" onClick={() => open(x)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-raise"><span className="num w-6 text-mute">{k + 1}</span><span className="flex-1">{t(x.name)}</span>{done.includes(x.id) && <Check size={16} className="text-good" aria-label={t(l('quiz solved', 'Quiz gelöst'))} />}</button></li>)}</ol></>;
}
function show(x: Lesson) { const s = useStore.getState(); applyView(x.view); if (x.part) s.set({ selected: x.part }); }
function LessonPage({ x, nr, onClose, onGo, onDone }: { x: Lesson; nr: number; onClose: () => void; onGo: (k: number) => void; onDone: () => void }) {
  const t = useT(), lang = useStore((s) => s.lang), config = useStore((s) => s.config), [deep, setDeep] = useState(false), [pick, setPick] = useState<number | null>(null);
  const n = (v: number, d = 0) => fmt(v, d, lang), ex = x.example(engine.config, engine.design, n);
  const need = x.needs?.drive, geared = config.drive === 'single' || config.drive === 'dual', missing = need && !(need === 'dual' ? config.drive === 'dual' : geared);
  useEffect(() => { if (pick === x.quiz.right) onDone(); }, [pick]);
  return <article>
    <div className="flex items-center justify-between gap-1 border-b border-line p-2"><Button onClick={onClose}><ChevronLeft size={15} />{t(l('All lessons', 'Alle Lektionen'))}</Button><span className="flex gap-1"><Button disabled={nr === 0} onClick={() => onGo(nr - 1)} title={t(l('Previous lesson', 'Vorige Lektion'))}><ChevronLeft size={15} /></Button><Button disabled={nr === LESSONS.length - 1} onClick={() => onGo(nr + 1)} title={t(l('Next lesson', 'Nächste Lektion'))}><ChevronRight size={15} /></Button></span></div>
    <div className="px-3 pt-3"><h2 className="text-[19px] font-semibold leading-tight">{nr + 1}. {t(x.name)}</h2>
      <div className="my-2 flex gap-1.5"><Button active={!deep} onClick={() => setDeep(false)}>{t(l('Beginner', 'Einsteiger'))}</Button><Button active={deep} onClick={() => setDeep(true)}>{t(l('Advanced', 'Fortgeschritten'))}</Button><Button onClick={() => show(x)}><Eye size={15} />{t(l('3D view', '3D-Ansicht'))}</Button></div>
      <p className="text-[15px] leading-relaxed">{t(deep ? x.deep : x.easy)}</p>
      {missing && need && <Note tone="warning">{t(l('This topic needs another drive.', 'Dieses Thema braucht einen anderen Antrieb.'))} <button type="button" className="text-torque underline" onClick={() => { if (useStore.getState().applyConfig({ ...config, drive: need })) show(x); }}>{t(l('Switch to', 'Wechseln zu'))}: {t(DRIVES[need].short)}</button></Note>}
    </div>
    {x.formulas.length > 0 && <Section title={t(l('Formulas', 'Formeln'))}><p className="num rounded bg-ink/60 px-2 py-1.5 text-[15px]">{x.formulas.map((f) => <span key={f} className="block">{f}</span>)}</p></Section>}
    <Section title={t(l('Example with this mill', 'Beispiel mit dieser Mühle'))}><p className="leading-relaxed">{t(ex)}</p></Section>
    <Section title={t(l('Quiz', 'Quiz'))}><p className="mb-2">{t(x.quiz.q)}</p><div className="space-y-1.5">{x.quiz.options.map((o, k) => { const right = pick !== null && k === x.quiz.right, wrong = pick === k && k !== x.quiz.right; return <button key={o.en} type="button" onClick={() => setPick(k)} className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left ${right ? 'bg-good/25 ring-1 ring-good' : wrong ? 'bg-bad/20 ring-1 ring-bad' : 'bg-raise hover:bg-line'}`}><span>{t(o)}</span>{right ? <Check size={16} className="text-good" /> : wrong ? <X size={16} className="text-bad" /> : null}</button>; })}</div>{pick !== null && <p className="mt-2" role="status"><b>{pick === x.quiz.right ? t(l('Correct.', 'Richtig.')) : t(l('Not quite.', 'Nicht ganz.'))}</b> {t(x.quiz.why)}</p>}</Section>
  </article>;
}
