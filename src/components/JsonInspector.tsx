import { Check, Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AuditSession } from '../types/audit';
import { downloadTextFile } from '../utils/storage';

interface JsonInspectorProps {
  session: AuditSession | null;
}

type JsonSlice = 'leadsBC' | 'geocoded' | 'rawA' | 'strippedAC' | 'mergedAC' | 'full';

export function JsonInspector({ session }: JsonInspectorProps) {
  const [slice, setSlice] = useState<JsonSlice>('leadsBC');
  const [copied, setCopied] = useState(false);

  const payload = useMemo(() => {
    if (!session) return { status: 'no_session_loaded' };
    switch (slice) {
      case 'geocoded':
        return session.geocodedArea ?? {};
      case 'rawA':
        return {
          totalElements: session.rawElements.length,
          previewSample: session.rawElements.slice(0, 60),
        };
      case 'strippedAC':
        return {
          strippedCount: session.strippedRecords.length,
          strippedRecords: session.strippedRecords,
        };
      case 'mergedAC':
        return {
          mergedCount: session.mergedDuplicates.length,
          mergedDuplicates: session.mergedDuplicates,
        };
      case 'leadsBC':
        return {
          count: session.leads.length,
          leads: session.leads.slice(0, 40),
          note:
            session.leads.length > 40
              ? 'Preview truncated to 40 leads; Download for full JSON.'
              : undefined,
        };
      case 'full':
        return {
          ...session,
          rawElements: `[${session.rawElements.length} elements — use Download for full dump]`,
        };
    }
  }, [session, slice]);

  const jsonString = useMemo(() => JSON.stringify(payload, null, 2), [payload]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore restricted clipboard
    }
  };

  return (
    <section className="surface-card">
      <div className="panel-head">
        <div className="filter-chips">
          {(
            [
              ['leadsBC', 'Leads'],
              ['geocoded', 'Geocode'],
              ['rawA', 'Raw OSM'],
              ['strippedAC', 'Stripped'],
              ['mergedAC', 'Merged'],
              ['full', 'Full session'],
            ] as Array<[JsonSlice, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip-btn ${slice === id ? 'active' : ''}`}
              onClick={() => setSlice(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-tonal btn-sm" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={!session}
            onClick={() =>
              session &&
              downloadTextFile(
                `biosphere-${slice}.json`,
                JSON.stringify(slice === 'full' ? session : payload, null, 2),
                'application/json'
              )
            }
          >
            <Download size={14} />
            <span>Download</span>
          </button>
        </div>
      </div>

      <pre className="json-pre">{jsonString}</pre>
    </section>
  );
}
