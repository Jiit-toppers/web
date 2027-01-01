/**
 * Lightweight, zero-dependency PDF 1.4 generator for a weekly batch timetable.
 * Produces a crisp landscape A4 sheet matching the official JIIT layout
 * (header, legend, MON–SAT x 8 slots with multi-hour spanning blocks & footer).
 * Pure JS so it works offline on mobile devices with almost zero bundle cost.
 */
import { minutesOf } from './timetable.mjs';
import { SEM2_BATCHES, SEM2_COMMON_NOTE, SEM2_TERM, getSem2BatchNote, getSem2BatchSlots, hasSaturdayClasses } from './sem2-even2027.mjs';

const PAGE_W = 842; // A4 landscape width (pt)
const PAGE_H = 595; // A4 landscape height (pt)

const DAY_LABELS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const SLOT_HEADERS = [
  { label: '9:00-9:50', start: 9 * 60, end: 9 * 60 + 50 },
  { label: '10:00-10:50', start: 10 * 60, end: 10 * 60 + 50 },
  { label: '11:00-11:50', start: 11 * 60, end: 11 * 60 + 50 },
  { label: '12:00-12:50', start: 12 * 60, end: 12 * 60 + 50 },
  { label: '1:00-1:50', start: 13 * 60, end: 13 * 60 + 50 },
  { label: '2:00-2:50', start: 14 * 60, end: 14 * 60 + 50 },
  { label: '3:00-3:50', start: 15 * 60, end: 15 * 60 + 50 },
  { label: '4:00-4:50', start: 16 * 60, end: 16 * 60 + 50 },
];

const COLORS = {
  lecture: { fill: '0.91 0.94 0.99', accent: '0.15 0.35 0.72', label: 'LECTURE' },
  tutorial: { fill: '0.90 0.96 0.92', accent: '0.13 0.50 0.30', label: 'TUTORIAL' },
  lab: { fill: '0.95 0.92 0.97', accent: '0.47 0.23 0.60', label: 'PRACTICAL' },
};

/** Escapes PDF literal string text and strips non-Latin-1 characters safely. */
function pdfStr(value) {
  return String(value ?? '')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, (ch) => (ch === '\u2022' ? '-' : ''))
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/** Simple width estimator for Helvetica so text centers neatly inside grid cells. */
function estimateWidth(text, size) {
  let width = 0;
  for (const ch of String(text)) {
    if ('ilI.,:;|\'! '.includes(ch)) width += 0.28;
    else if ('MW@#%&'.includes(ch)) width += 0.85;
    else if (ch >= 'A' && ch <= 'Z') width += 0.66;
    else width += 0.52;
  }
  return width * size;
}

function drawCentered(cmds, text, cx, y, size, font, rgb) {
  const safe = String(text ?? '');
  const x = cx - estimateWidth(safe, size) / 2;
  cmds.push(`${rgb} rg BT /${font} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${pdfStr(safe)}) Tj ET`);
}

function colIndexForStart(startMin) {
  return SLOT_HEADERS.findIndex((h) => h.start === startMin);
}

function colSpanForSlot(startMin, endMin) {
  const startIdx = colIndexForStart(startMin);
  if (startIdx < 0) return { startIdx: 0, span: 1 };
  let endIdx = startIdx;
  for (let i = startIdx; i < SLOT_HEADERS.length; i += 1) {
    if (SLOT_HEADERS[i].start < endMin) endIdx = i;
  }
  return { startIdx, span: Math.max(1, endIdx - startIdx + 1) };
}

/**
 * Builds the PDF bytes for a timetable.
 * @param {{ batch: string, slots: import('./timetable.mjs').TimetableSlot[], term?: string, note?: string | null, pageLabel?: string }} opts
 * @returns {Uint8Array}
 */
export function buildTimetablePdf({ batch, slots, term = SEM2_TERM, note = null, pageLabel = '' }) {
  const cmds = [];

  // White page background
  cmds.push(`1 1 1 rg 0 0 ${PAGE_W} ${PAGE_H} re f`);

  // Header
  const left = 28;
  const right = PAGE_W - 28;
  const tableW = right - left;

  cmds.push(`0.07 0.13 0.22 rg BT /F2 26 Tf ${left} 546 Td (${pdfStr(`BATCH ${batch}`)}) Tj ET`);
  cmds.push(`0.33 0.39 0.46 rg BT /F1 11 Tf ${left} 528 Td (${pdfStr(term)}) Tj ET`);
  cmds.push(`0.22 0.28 0.36 rg BT /F2 10 Tf ${right - 108} 548 Td (WEEKLY TIMETABLE) Tj ET`);

  // Legend
  const legendItems = [
    { key: 'lecture', label: 'Lecture', x: left },
    { key: 'tutorial', label: 'Tutorial', x: left + 102 },
    { key: 'lab', label: 'Practical', x: left + 206 },
  ];
  for (const item of legendItems) {
    const c = COLORS[item.key];
    cmds.push(`${c.fill} rg ${c.accent} RG 1 w ${item.x} 503 11 11 re B`);
    cmds.push(`0.25 0.31 0.39 rg BT /F1 9.5 Tf ${item.x + 16} 505.5 Td (${item.label}) Tj ET`);
  }

  // Table geometry
  const dayColW = 70;
  const slotColW = (tableW - dayColW) / SLOT_HEADERS.length;
  const headerH = 29;
  const rowH = 63;
  const tableTop = 486;

  // Header row
  cmds.push(`0.08 0.16 0.26 rg ${left} ${tableTop - headerH} ${tableW} ${headerH} re f`);
  drawCentered(cmds, 'DAY', left + dayColW / 2, tableTop - headerH / 2 - 3.5, 9, 'F2', '1 1 1');
  SLOT_HEADERS.forEach((h, i) => {
    const cx = left + dayColW + i * slotColW + slotColW / 2;
    drawCentered(cmds, h.label, cx, tableTop - headerH / 2 - 3.5, 8.2, 'F2', '1 1 1');
  });

  // Grid rows MON–SAT
  for (let d = 1; d <= 6; d += 1) {
    const rowTop = tableTop - headerH - (d - 1) * rowH;
    const rowBottom = rowTop - rowH;

    // Day cell
    cmds.push(`0.93 0.95 0.97 rg 0.83 0.86 0.90 RG 0.6 w ${left} ${rowBottom} ${dayColW} ${rowH} re B`);
    drawCentered(cmds, DAY_LABELS[d - 1], left + dayColW / 2, rowBottom + rowH / 2 - 3.5, 10, 'F2', '0.10 0.16 0.25');

    // Default empty cells + break cell
    for (let c = 0; c < SLOT_HEADERS.length; c += 1) {
      const x = left + dayColW + c * slotColW;
      const isBreak = c === 3;
      cmds.push(`${isBreak ? '0.93 0.94 0.96' : '1 1 1'} rg 0.84 0.87 0.91 RG 0.5 w ${x.toFixed(1)} ${rowBottom.toFixed(1)} ${slotColW.toFixed(1)} ${rowH} re B`);
      if (isBreak) {
        drawCentered(cmds, 'BREAK', x + slotColW / 2, rowBottom + rowH / 2 - 3, 7.5, 'F1', '0.42 0.47 0.53');
      }
    }

    // Scheduled slots
    const daySlots = (slots ?? []).filter((s) => s.day === d);
    for (const slot of daySlots) {
      const startMin = minutesOf(slot.start);
      const endMin = minutesOf(slot.end);
      if (startMin === null || endMin === null || endMin <= startMin) continue;
      const { startIdx, span } = colSpanForSlot(startMin, endMin);
      const x = left + dayColW + startIdx * slotColW;
      const w = span * slotColW;
      const style = COLORS[slot.kind] ?? COLORS.lecture;

      // Cell fill + border + left accent bar
      cmds.push(`${style.fill} rg 0.82 0.85 0.89 RG 0.6 w ${x.toFixed(1)} ${rowBottom.toFixed(1)} ${w.toFixed(1)} ${rowH} re B`);
      cmds.push(`${style.accent} rg ${x.toFixed(1)} ${rowBottom.toFixed(1)} 2.8 ${rowH} re f`);

      const cx = x + w / 2 + 1;
      const codeRoom = slot.room ? `${slot.code} - ${slot.room}` : slot.code;
      drawCentered(cmds, style.label, cx, rowBottom + 47, 6.8, 'F2', style.accent);
      drawCentered(cmds, codeRoom, cx, rowBottom + 35, 8.2, 'F2', '0.09 0.14 0.22');
      drawCentered(cmds, slot.subject, cx, rowBottom + 23, 7.5, 'F1', '0.18 0.23 0.30');
      if (slot.teacher) {
        drawCentered(cmds, slot.teacher, cx, rowBottom + 11, 7.3, 'F1', style.accent);
      }
    }
  }

  // Outer table border
  const totalH = headerH + 6 * rowH;
  cmds.push(`0.74 0.78 0.84 RG 0.8 w ${left} ${tableTop - totalH} ${tableW} ${totalH} re S`);

  // Footer
  const hasSat = (slots ?? []).some((s) => s.day === 6);
  const satLine = hasSat
    ? 'Saturday: Classes scheduled. | Blank cells: no scheduled class.'
    : 'Saturday: No classes listed for this batch. | Blank cells: no scheduled class.';
  cmds.push(`0.35 0.40 0.47 rg BT /F1 7.6 Tf ${left} 64 Td (${pdfStr(satLine)}) Tj ET`);
  cmds.push(`0.35 0.40 0.47 rg BT /F1 7.6 Tf ${left} 52 Td (${pdfStr(SEM2_COMMON_NOTE)}) Tj ET`);
  cmds.push(`0.35 0.40 0.47 rg BT /F1 7.6 Tf ${left} 40 Td (${pdfStr('Generated by JIIT Toppers. Class cells show subject code, room, subject shorthand and faculty initials as in the workbook.')}) Tj ET`);
  if (note) {
    cmds.push(`0.35 0.40 0.47 rg BT /F1 7.6 Tf ${left} 28 Td (${pdfStr(note)}) Tj ET`);
  }
  if (pageLabel) {
    cmds.push(`0.35 0.40 0.47 rg BT /F1 8 Tf ${right - 40} 40 Td (${pdfStr(pageLabel)}) Tj ET`);
  }

  const stream = cmds.join('\n');
  const encoder = new TextEncoder();
  const streamBytes = encoder.encode(stream);

  // Assemble PDF 1.4 objects with exact byte offsets
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const offsets = [];
  let cursor = header.length;
  for (const obj of objects) {
    offsets.push(cursor);
    cursor += encoder.encode(obj).length;
  }

  const xrefOffset = cursor;
  const xrefLines = [
    'xref',
    `0 ${objects.length + 1}`,
    '0000000000 65535 f ',
    ...offsets.map((off) => `${String(off).padStart(10, '0')} 00000 n `),
    'trailer',
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    'startxref',
    String(xrefOffset),
    '%%EOF\n',
  ];

  return encoder.encode(`${header}${objects.join('')}${xrefLines.join('\n')}`);
}

/**
 * Generates a ready-to-download/share PDF for one of the 49 Semester 2 batches.
 */
export function buildSem2BatchPdf(batch) {
  const key = String(batch ?? '').toUpperCase().replace(/[\s-]+/g, '');
  const slots = getSem2BatchSlots(key);
  if (!slots) return null;
  const idx = SEM2_BATCHES.indexOf(key);
  const pageLabel = idx >= 0 ? `${idx + 1} / ${SEM2_BATCHES.length}` : '';
  const bytes = buildTimetablePdf({
    batch: key,
    slots,
    term: SEM2_TERM,
    note: getSem2BatchNote(key),
    pageLabel,
  });
  return {
    batch: key,
    filename: `JIIT-Sem2-Batch-${key}-Timetable.pdf`,
    bytes,
    hasSaturday: hasSaturdayClasses(key),
  };
}
