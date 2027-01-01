'use client';

import { useMemo, useState } from 'react';
import { CalendarCheck2, Download, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/interactive';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import {
  SEM2_BATCHES,
  SEM2_BATCH_GROUPS,
  SEM2_TERM,
  getSem2BatchNote,
  getSem2BatchSlots,
  hasSaturdayClasses,
  hasSem2Batch,
} from '@/lib/timetable/sem2-even2027.mjs';
import { buildSem2BatchPdf } from '@/lib/timetable/pdf.mjs';
import { useTimetable } from './use-timetable';

const newId = () => window.crypto.randomUUID().slice(0, 18);

function triggerPdfDownload(filename: string, bytes: Uint8Array) {
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Selector for the official B.Tech Semester 2 (Even 2027) timetables across all
 * 49 batches, with one-click load, batch PDF download, and native mobile share.
 */
export function Sem2BatchPicker({ defaultBatch }: { defaultBatch?: string | null }) {
  const initialBatch = useMemo(() => {
    const clean = String(defaultBatch ?? '').toUpperCase().replace(/[\s-]+/g, '');
    return hasSem2Batch(clean) ? clean : SEM2_BATCHES[0];
  }, [defaultBatch]);

  const [selected, setSelected] = useState<string>(initialBatch);
  const [slots, setSlots] = useTimetable();
  const confirm = useConfirm();
  const toast = useToast();

  const batchSlots = useMemo(() => getSem2BatchSlots(selected) ?? [], [selected]);
  const note = useMemo(() => getSem2BatchNote(selected), [selected]);
  const saturday = useMemo(() => hasSaturdayClasses(selected), [selected]);
  const practicalCount = useMemo(() => batchSlots.filter(slot => slot.kind === 'lab').length, [batchSlots]);

  async function loadBatch() {
    if (!batchSlots.length) return;
    if (slots.length > 0) {
      const answer = await confirm({
        title: `Load Batch ${selected} timetable?`,
        description: `This replaces your current ${slots.length} classes with ${batchSlots.length} classes from ${SEM2_TERM}. Export a CSV first if you want to keep your current semester.`,
        confirmLabel: `Load Batch ${selected}`,
        cancelLabel: 'Keep current',
      });
      if (!answer.confirmed) return;
    }
    setSlots(batchSlots.map(slot => ({ ...slot, id: newId() })));
    toast.success(`Loaded Batch ${selected}`, `${batchSlots.length} classes added for ${SEM2_TERM}.`);
  }

  function downloadPdf() {
    const pdf = buildSem2BatchPdf(selected);
    if (!pdf) {
      toast.error('PDF unavailable', `Could not generate a PDF for Batch ${selected}.`);
      return;
    }
    triggerPdfDownload(pdf.filename, pdf.bytes);
    toast.success('PDF downloaded', `Saved ${pdf.filename}.`);
  }

  async function sharePdf() {
    const pdf = buildSem2BatchPdf(selected);
    if (!pdf) {
      toast.error('Share unavailable', `Could not prepare Batch ${selected} PDF.`);
      return;
    }
    const blob = new Blob([pdf.bytes.buffer.slice(pdf.bytes.byteOffset, pdf.bytes.byteOffset + pdf.bytes.byteLength) as ArrayBuffer], { type: 'application/pdf' });
    const file = new File([blob], pdf.filename, { type: 'application/pdf' });
    const title = `JIIT Batch ${selected} Timetable (${SEM2_TERM})`;
    const text = `Weekly timetable PDF for Batch ${selected} — ${SEM2_TERM}.`;

    try {
      if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title, text, files: [file] });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title, text, url: `${window.location.origin}/timetable` });
        return;
      }
      triggerPdfDownload(pdf.filename, pdf.bytes);
      toast.success('PDF downloaded to share', 'Your browser does not support direct file sharing, so the PDF was downloaded instead.');
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') {
        triggerPdfDownload(pdf.filename, pdf.bytes);
        toast.info('PDF downloaded', 'Sharing was unavailable, so the batch PDF was saved to your device.');
      }
    }
  }

  return (
    <section className="card stack stack-sm sem2-picker" aria-labelledby="sem2-picker-title">
      <div className="tt-head">
        <div className="stack" style={{ gap: 2 }}>
          <h2 id="sem2-picker-title" className="h5">Semester 2 Timetables <span className="badge badge-accent">Even 2027</span></h2>
          <p className="small muted">{SEM2_TERM} &middot; {SEM2_BATCHES.length} official batches</p>
        </div>
      </div>

      <div className="sem2-controls">
        <label className="field">
          <span className="field-label">Select batch</span>
          <select
            className="select"
            value={selected}
            onChange={event => setSelected(event.target.value)}
            aria-label="Select Semester 2 batch"
          >
            {SEM2_BATCH_GROUPS.map(({ group, batches }) => (
              <optgroup key={group} label={`Series ${group}`}>
                {batches.map(batch => (
                  <option key={batch} value={batch}>Batch {batch}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <div className="sem2-actions">
          <Button variant="primary" onClick={() => void loadBatch()}>
            <CalendarCheck2 size={15} aria-hidden="true" /> Load Batch {selected}
          </Button>
          <Button onClick={downloadPdf}>
            <Download size={15} aria-hidden="true" /> Download PDF
          </Button>
          <Button variant="ghost" onClick={() => void sharePdf()}>
            <Share2 size={15} aria-hidden="true" /> Share PDF
          </Button>
        </div>
      </div>

      <p className="tiny muted">
        {batchSlots.length} weekly sessions ({practicalCount} practical{practicalCount === 1 ? '' : 's'}) &middot; {saturday ? 'Saturday classes scheduled' : 'No Saturday classes'}.
      </p>
      {note && <p className="tiny muted sem2-note" role="note">{note}</p>}
    </section>
  );
}
