export interface Note {
  id: string;
  content: string;
  createdAt: string;
}

export const NOTES_STORAGE_KEY = "zeze1_notes";
export const NOTES_UPDATED_EVENT = "zeze1-notes-updated";

export function loadNotes(): Note[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Note[]) : [];
  } catch {
    return [];
  }
}

export function saveNotes(notes: Note[]): void {
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    window.dispatchEvent(new CustomEvent(NOTES_UPDATED_EVENT));
  } catch {}
}

export function addNote(content: string): Note {
  const trimmed = content.trim();
  const note: Note = {
    id: crypto.randomUUID(),
    content: trimmed,
    createdAt: new Date().toISOString(),
  };
  const all = loadNotes();
  saveNotes([note, ...all]);
  return note;
}
