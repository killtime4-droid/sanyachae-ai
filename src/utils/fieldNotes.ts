/**
 * Constellation Phase 5: Offline Field Notes Journal (`sanyachae_field_notes`)
 *
 * Stores personal discovery date, season, habitat (shade/sun/valley/ridge),
 * and concise field memo per species in `localStorage` via `storageGuard.ts`.
 * Included in `backupManager.ts` JSON export & safe merge restore.
 */

import { safeGetJson, safeSetItem } from './storageGuard.ts';
import { buildSpeciesIdentityKey } from './userSpeciesDb.ts';

export const FIELD_NOTES_STORAGE_KEY = 'sanyachae_field_notes';
const MAX_FIELD_NOTES = 500;

export type FieldNoteSeason = 'spring' | 'summer' | 'autumn' | 'winter';
export type FieldNoteHabitat = 'shade' | 'sun' | 'valley' | 'ridge';

export interface FieldNoteEntry {
  id: string;
  speciesKey: string;
  speciesName: string;
  scientificName?: string;
  date: string; // YYYY-MM-DD
  season: FieldNoteSeason;
  habitat: FieldNoteHabitat;
  memo: string;
  updatedAt: number;
}

export function getDefaultSeasonForDate(dateStr?: string): FieldNoteSeason {
  const d = dateStr ? new Date(dateStr) : new Date();
  const month = Number.isNaN(d.getTime()) ? new Date().getMonth() + 1 : d.getMonth() + 1;
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

export function getTodayDateInputValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getAllFieldNotes(): FieldNoteEntry[] {
  const parsed = safeGetJson<unknown>(FIELD_NOTES_STORAGE_KEY, []);
  if (!Array.isArray(parsed)) return [];
  return (parsed as FieldNoteEntry[]).filter(
    (item) => item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim().length > 0
  );
}

export function getFieldNotesForSpecies(
  scientificName?: string | null,
  speciesName?: string | null
): FieldNoteEntry[] {
  const sciKey = buildSpeciesIdentityKey(scientificName, null);
  const nameKey = buildSpeciesIdentityKey(null, speciesName);
  if (!sciKey && !nameKey) return [];

  return getAllFieldNotes()
    .filter((note) => {
      if (sciKey && note.speciesKey === sciKey) return true;
      if (nameKey && note.speciesKey === nameKey) return true;
      if (sciKey && note.scientificName && buildSpeciesIdentityKey(note.scientificName, null) === sciKey) {
        return true;
      }
      if (nameKey && note.speciesName && buildSpeciesIdentityKey(null, note.speciesName) === nameKey) {
        return true;
      }
      return false;
    })
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function saveFieldNote(input: {
  id?: string;
  scientificName?: string | null;
  speciesName: string;
  date: string;
  season: FieldNoteSeason;
  habitat: FieldNoteHabitat;
  memo: string;
}): FieldNoteEntry[] {
  const existing = getAllFieldNotes();
  const speciesKey =
    buildSpeciesIdentityKey(input.scientificName, input.speciesName) || `note:${Date.now()}`;
  const now = Date.now();
  const entry: FieldNoteEntry = {
    id: input.id && input.id.trim() ? input.id.trim() : `fn_${now}_${Math.random().toString(36).slice(2, 6)}`,
    speciesKey,
    speciesName: input.speciesName.trim() || input.scientificName?.trim() || 'Unknown',
    scientificName: input.scientificName?.trim() || undefined,
    date: input.date || getTodayDateInputValue(),
    season: input.season,
    habitat: input.habitat,
    memo: input.memo.trim(),
    updatedAt: now,
  };

  const next = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(0, MAX_FIELD_NOTES);
  safeSetItem(FIELD_NOTES_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function deleteFieldNote(id: string): FieldNoteEntry[] {
  const next = getAllFieldNotes().filter((item) => item.id !== id);
  safeSetItem(FIELD_NOTES_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function getFieldNotesCount(): number {
  return getAllFieldNotes().length;
}
