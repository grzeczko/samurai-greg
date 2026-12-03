import { useEffect, useRef, useState } from 'react';
import { GATE_PROBE_BUILD, gateProbeConfig } from '../experience/gateProbe.js';
import { questDiagnosticsEnabled } from '../experience/questDiagnostics.js';

export default function QuestDiagnosticExport() {
  const [snapshot, setSnapshot] = useState('');
  const [revealReady, setRevealReady] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const revealRef = useRef(null);
  useEffect(() => {
    if (!GATE_PROBE_BUILD || !questDiagnosticsEnabled()) return;
    const offerReveal = event => {
      revealRef.current = event.detail;
      setRevealed(false);
      setRevealReady(true);
    };
    window.addEventListener('quest-gate-probe-reveal', offerReveal);
    return () => window.removeEventListener('quest-gate-probe-reveal', offerReveal);
  }, []);
  if (!questDiagnosticsEnabled()) return null;
  const probe = gateProbeConfig();
  const showGate = () => {
    const reveal = revealRef.current;
    if (!reveal) return;
    revealRef.current = null;
    setRevealed(true);
    reveal();
  };
  const diagnostics = window.questDiagnostics;
  const { build } = diagnostics.read();
  return <>{revealReady && <button type="button"
    className="fixed right-3 top-1 z-[9999] min-h-11 touch-manipulation rounded bg-amber-200 px-3 text-slate-950"
    disabled={revealed}
    onTouchStart={event => { event.stopPropagation(); showGate(); }}
    onClick={showGate}>{revealed ? 'Gate revealed' : 'Reveal Golden Gate'}</button>}<details className="bg-slate-950 p-2 text-sm text-slate-200">
    <summary className="cursor-pointer p-2">Quest diagnostics ({build.label})</summary>
    <div className="flex flex-wrap gap-2 p-2">
      {probe?.checkpoint && <span>Unranked gate checkpoint · {probe.variant}</span>}
      <button className="min-h-11 rounded border px-3" onClick={() => diagnostics.download()}>Download diagnostics</button>
      <button className="min-h-11 rounded border px-3" onClick={() => setSnapshot(JSON.stringify(diagnostics.read(), null, 2))}>Show JSON to copy</button>
    </div>
    {snapshot && <textarea aria-label="Diagnostic JSON" readOnly value={snapshot} className="min-h-40 w-full text-slate-950" />}
  </details></>;
}
