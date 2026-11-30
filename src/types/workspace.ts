export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
}

export interface NoteDoc {
  id: string;
  title: string;
  content: string;
  folderId: string | null;
  tags: string[];
  pinned?: boolean;
  targetWordCount?: number | null;
  updatedAt: number;
  createdAt: number;
}

export type NoteMeta = Pick<
  NoteDoc,
  'id' | 'title' | 'folderId' | 'tags' | 'pinned' | 'updatedAt' | 'createdAt'
>;

export type NoteSortMode = 'updated' | 'title' | 'created';

export type ViewMode = 'edit' | 'split' | 'preview';

export type ThemeMode = 'light' | 'dark';

export type SaveStatus = 'saved' | 'saving' | 'error';

export interface NoteTemplate {
  id: string;
  name: string;
  content: string;
  tags: string[];
  createdAt: number;
}

export interface SearchMatch {
  note: NoteDoc;
  folderPath: string;
  titleMatch: boolean;
  tagMatches: string[];
  snippet: string;
  matchCount: number;
}

export interface DocumentStats {
  words: number;
  characters: number;
  lines: number;
  readingMinutes: number;
}

export interface TocHeading {
  id: string;
  text: string;
  level: number;
}

export interface StoredImageRecord {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  createdAt: number;
}

export interface DeletedFolderSnapshot {
  folders: Folder[];
  notes: NoteDoc[];
}

export interface WorkspaceBackup {
  version: 1;
  exportedAt: number;
  folders: Folder[];
  notes: NoteDoc[];
  templates: NoteTemplate[];
  images?: StoredImageRecord[];
}
