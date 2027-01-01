import type { TimetableSlot } from './timetable.mjs';

export const SEM2_TERM: string;
export const SEM2_COMMON_NOTE: string;
export const SEM2_SUBJECTS: Record<string, string>;
export const SEM2_BATCH_NOTES: Record<string, string>;
export const SEM2_BATCHES: string[];
export const SEM2_BATCH_GROUPS: { group: string; batches: string[] }[];
export function hasSem2Batch(batch: unknown): boolean;
export function getSem2BatchSlots(batch: unknown): TimetableSlot[] | null;
export function getSem2BatchNote(batch: unknown): string | null;
export function hasSaturdayClasses(batch: unknown): boolean;
