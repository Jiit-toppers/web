import type { TimetableSlot } from './timetable.mjs';

export function buildTimetablePdf(opts: {
  batch: string;
  slots: TimetableSlot[];
  term?: string;
  note?: string | null;
  pageLabel?: string;
}): Uint8Array;

export function buildSem2BatchPdf(batch: string): {
  batch: string;
  filename: string;
  bytes: Uint8Array;
  hasSaturday: boolean;
} | null;
