import assert from 'node:assert/strict';
import test from 'node:test';
import { detectClashes, minutesOf, normaliseSlot } from '../lib/timetable/timetable.mjs';
import {
  SEM2_BATCHES,
  SEM2_BATCH_GROUPS,
  SEM2_BATCH_NOTES,
  SEM2_TERM,
  getSem2BatchNote,
  getSem2BatchSlots,
  hasSaturdayClasses,
  hasSem2Batch,
} from '../lib/timetable/sem2-even2027.mjs';
import { buildSem2BatchPdf } from '../lib/timetable/pdf.mjs';

const EXPECTED_BATCHES = [
  'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A10', 'A15', 'A16', 'A17', 'A18',
  'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12', 'B13', 'B14', 'B15', 'B16', 'B17', 'B18', 'B20',
  'C1', 'C2', 'C3', 'C4', 'C5',
  'D1', 'D2', 'D3', 'D4',
  'G1', 'G2', 'G3', 'G4', 'G5', 'G6',
  'H1', 'H2',
];

test('contains all 49 official Semester 2 Even 2027 batches in PDF order', () => {
  assert.equal(SEM2_BATCHES.length, 49);
  assert.deepEqual(SEM2_BATCHES, EXPECTED_BATCHES);
  assert.equal(SEM2_TERM, 'B.Tech II Semester | Even 2027');
  assert.equal(SEM2_BATCH_GROUPS.reduce((sum, g) => sum + g.batches.length, 0), 49);
  assert.equal(hasSem2Batch('b-7'), true);
  assert.equal(hasSem2Batch(' a 15 '), true);
  assert.equal(hasSem2Batch('Z99'), false);
});

test('every slot in all 49 batches is valid and clash-free', () => {
  for (const batch of SEM2_BATCHES) {
    const slots = getSem2BatchSlots(batch);
    assert.ok(Array.isArray(slots) && slots.length >= 18, `${batch} should have at least 18 slots`);

    const ids = new Set();
    for (const slot of slots) {
      const checked = normaliseSlot(slot);
      assert.equal(checked.ok, true, `${batch} invalid slot: ${JSON.stringify(slot)}`);
      assert.equal(checked.slot.id, slot.id, `${batch} id should round-trip cleanly`);
      assert.equal(ids.has(slot.id), false, `${batch} duplicate id ${slot.id}`);
      ids.add(slot.id);
      assert.ok(slot.code.length > 0, `${batch} missing subject code`);
      assert.ok(slot.room.length > 0, `${batch} missing room`);
      assert.ok(slot.teacher.length > 0, `${batch} missing teacher`);
      assert.ok(slot.day >= 1 && slot.day <= 6, `${batch} invalid day ${slot.day}`);
    }

    const clashes = detectClashes(slots);
    assert.deepEqual(clashes, [], `${batch} has overlapping classes: ${JSON.stringify(clashes)}`);
  }
});

test('multi-hour practicals preserve exact spans and durations', () => {
  // 3-hour GE112 Workshop practical (09:00-11:50 = 170 min) in A1 Thu
  const a1 = getSem2BatchSlots('A1');
  const a1Workshop = a1.find(s => s.day === 4 && s.code === 'GE112');
  assert.ok(a1Workshop);
  assert.equal(a1Workshop.kind, 'lab');
  assert.equal(minutesOf(a1Workshop.end) - minutesOf(a1Workshop.start), 170);

  // 2-hour PH271 lab (10:00-11:50 = 110 min) in A1 Tue
  const a1Phy = a1.find(s => s.day === 2 && s.code === 'PH271');
  assert.ok(a1Phy);
  assert.equal(minutesOf(a1Phy.end) - minutesOf(a1Phy.start), 110);

  // Saturday class detection matches PDF notes
  assert.equal(hasSaturdayClasses('A1'), true);
  assert.equal(hasSaturdayClasses('A5'), false);
  assert.equal(hasSaturdayClasses('C1'), false);
  assert.equal(hasSaturdayClasses('C2'), true);
  assert.equal(hasSaturdayClasses('H2'), true);

  // Edge case: Saturday 12:00-12:50 tutorial in A18 and D4
  assert.ok(getSem2BatchSlots('A18').some(s => s.day === 6 && s.start === '12:00' && s.end === '12:50'));
  assert.ok(getSem2BatchSlots('D4').some(s => s.day === 6 && s.start === '12:00' && s.end === '12:50'));

  // Backlog notes preserved verbatim
  for (const batch of ['A7', 'A8', 'B1', 'B2', 'B5', 'B6', 'B11', 'B12']) {
    assert.ok(getSem2BatchNote(batch)?.includes('Backlog section separately lists'), `${batch} missing backlog note`);
  }
  assert.equal(Object.keys(SEM2_BATCH_NOTES).length, 8);
});

test('generates a valid PDF 1.4 file for every single batch', () => {
  const decoder = new TextDecoder();
  for (const batch of SEM2_BATCHES) {
    const pdf = buildSem2BatchPdf(batch);
    assert.ok(pdf, `${batch} pdf should be generated`);
    assert.equal(pdf.filename, `JIIT-Sem2-Batch-${batch}-Timetable.pdf`);
    const text = decoder.decode(pdf.bytes);
    assert.ok(text.startsWith('%PDF-1.4\n'), `${batch} missing PDF header`);
    assert.ok(text.trimEnd().endsWith('%%EOF'), `${batch} missing PDF EOF`);
    assert.ok(text.includes(`BATCH ${batch}`), `${batch} missing batch heading`);
    assert.ok(text.includes('Even 2027'), `${batch} missing term label`);
    const codes = [...new Set(getSem2BatchSlots(batch).map(s => s.code))];
    for (const code of codes) {
      assert.ok(text.includes(code), `${batch} PDF missing subject code ${code}`);
    }
  }
  assert.equal(buildSem2BatchPdf('INVALID'), null);
});
