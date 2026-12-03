import { useState } from 'react';
import { questDiagnosticsEnabled } from '../experience/questDiagnostics.js';

export default function QuestDiagnosticExport() {
  const [snapshot, setSnapshot] = useState('');
  if (!questDiagnosticsEnabled()) return null;
  const diagnostics = window.questDiagnostics;
  const { build } = diagnostics.read();
  return <details className="bg-slate-950 p-2 text-sm text-slate-200">
    <summary className="cursor-pointer p-2">Quest diagnostics ({build.label})</summary>
    <div className="flex flex-wrap gap-2 p-2">
      <button className="min-h-11 rounded border px-3" onClick={() => diagnostics.download()}>Download diagnostics</button>
      <button className="min-h-11 rounded border px-3" onClick={() => setSnapshot(JSON.stringify(diagnostics.read(), null, 2))}>Show JSON to copy</button>
    </div>
    {snapshot && <textarea aria-label="Diagnostic JSON" readOnly value={snapshot} className="min-h-40 w-full text-slate-950" />}
  </details>;
}
