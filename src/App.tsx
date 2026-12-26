import { lazy, Suspense, useEffect } from 'react';
import { Activity, AlertTriangle, BookOpen, Calculator, GitCompare, GraduationCap, Info, ListTree, Play, Settings2 } from 'lucide-react';
import { l } from './i18n';
import { useStore } from './store/store';
import './store/actions';
import { Header } from './ui/Header';
import { ViewBar } from './ui/ViewBar';
import { Operate } from './ui/Operate';
import { Configure } from './ui/Configure';
import { Components, Faults, Glossary } from './ui/Lists';
import { Academy } from './ui/Academy';
import { Details } from './ui/Details';
import { Calculators } from './ui/Calculators';
import { setSound } from './ui/sound';
import { Tabs, useT } from './ui/kit';

const Scene = lazy(() => import('./scene/Scene')), Monitoring = lazy(() => import('./ui/Monitoring')), Compare = lazy(() => import('./ui/Compare')), Bottom = lazy(() => import('./ui/Bottom'));

export default function App() {
  const s = useStore(), t = useT(); // "tick" changes 8 times per second, so every panel shows live values
  useEffect(() => { document.documentElement.lang = s.lang; }, [s.lang]);
  useEffect(() => { setSound(s.sound); return () => setSound(false); }, [s.sound]);
  const wait = <p className="p-4 text-mute">{t(l('Loading …', 'Wird geladen …'))}</p>;
  return <div className="flex h-full flex-col">
    <Header />
    <div className="relative flex min-h-0 flex-1">
      {s.leftOpen && <aside className="absolute inset-y-0 left-0 z-30 flex w-[min(21.5rem,92vw)] flex-col border-r border-line bg-panel lg:static lg:shrink-0" aria-label={t(l('Controls and lessons', 'Bedienung und Lektionen'))}>
        <Tabs value={s.leftTab} onChange={(leftTab) => s.set({ leftTab })} items={[{ id: 'operate', name: t(l('Operate', 'Betrieb')), icon: <Play size={17} /> }, { id: 'configure', name: t(l('Configure', 'Auslegen')), icon: <Settings2 size={17} /> }, { id: 'components', name: t(l('Parts', 'Bauteile')), icon: <ListTree size={17} /> }, { id: 'faults', name: t(l('Faults', 'Fehler')), icon: <AlertTriangle size={17} /> }, { id: 'academy', name: t(l('Lessons', 'Lektionen')), icon: <GraduationCap size={17} /> }, { id: 'glossary', name: t(l('Glossary', 'Glossar')), icon: <BookOpen size={17} /> }]} />
        <div className="scroll min-h-0 flex-1" role="tabpanel">{{ operate: <Operate />, configure: <Configure />, components: <Components />, faults: <Faults />, academy: <Academy />, glossary: <Glossary /> }[s.leftTab]}</div>
      </aside>}
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="relative min-h-0 flex-1"><Suspense fallback={wait}><Scene /></Suspense><ViewBar />
          {s.notice && <div role="status" className="absolute left-1/2 top-24 z-40 max-w-[min(30rem,90%)] -translate-x-1/2 rounded bg-torque px-3 py-2 font-medium text-ink shadow-lg">{t(s.notice)}</div>}
          {s.recording && <div className="absolute right-3 top-14 flex items-center gap-2 rounded bg-ink/85 px-2.5 py-1 text-[13px]"><span className="fault-dot" />{t(l('Recording', 'Aufnahme läuft'))}</div>}
        </main>
        {s.bottomOpen && <div className="h-[13.5rem] shrink-0 border-t border-line bg-panel"><Suspense fallback={wait}><Bottom /></Suspense></div>}
      </div>
      {s.rightOpen && <aside className="absolute inset-y-0 right-0 z-20 flex w-[min(23rem,92vw)] flex-col border-l border-line bg-panel lg:static lg:shrink-0" aria-label={t(l('Details and calculations', 'Details und Berechnungen'))}>
        <Tabs value={s.rightTab} onChange={(rightTab) => s.set({ rightTab })} items={[{ id: 'details', name: t(l('Details', 'Details')), icon: <Info size={17} /> }, { id: 'calculator', name: t(l('Calculators', 'Rechner')), icon: <Calculator size={17} /> }, { id: 'monitoring', name: t(l('Monitoring', 'Überwachung')), icon: <Activity size={17} /> }, { id: 'compare', name: t(l('Compare', 'Vergleich')), icon: <GitCompare size={17} /> }]} />
        <div className="scroll min-h-0 flex-1" role="tabpanel"><Suspense fallback={wait}>{{ details: <Details />, calculator: <Calculators />, monitoring: <Monitoring />, compare: <Compare /> }[s.rightTab]}</Suspense></div>
      </aside>}
    </div>
  </div>;
}
