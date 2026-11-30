import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SEED_FOLDERS, SEED_NOTES, SEED_TEMPLATES } from '../data/seedWorkspace';
import { useDebouncedValue } from './useDebouncedValue';
import {
  DeletedFolderSnapshot,
  Folder,
  NoteDoc,
  NoteSortMode,
  NoteTemplate,
  SaveStatus,
  SearchMatch,
  ThemeMode,
  ViewMode,
  WorkspaceBackup,
} from '../types/workspace';
import { parseImportedMarkdownFile, searchNotes } from '../utils/markdown';

const EMPTY_SEARCH_RESULTS: SearchMatch[] = [];

export const STORAGE_KEYS = {
  FOLDERS: 'vellum_folders_v1',
  NOTES: 'vellum_notes_v1',
  TEMPLATES: 'vellum_templates_v1',
  ACTIVE_NOTE: 'vellum_active_note_v1',
  LAST_BACKUP: 'vellum_last_backup_v1',
  FIRST_SEEN: 'vellum_first_seen_v1',
  EXPANDED_FOLDERS: 'vellum_expanded_folders_v1',
  VIEW_MODE: 'vellum_view_mode_v1',
  THEME: 'vellum_theme_v1',
  SPLIT_RATIO: 'vellum_split_ratio_v1',
  SORT_MODE: 'vellum_sort_mode_v1',
} as const;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readSanitizedStorage<T>(
  key: string,
  fallback: T,
  sanitize: (parsed: unknown) => T | null
): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return sanitize(JSON.parse(raw)) ?? fallback;
  } catch {
    return fallback;
  }
}

function readStringStorage(key: string, fallback: string | null): string | null {
  const value = readStorage<unknown>(key, fallback);
  return typeof value === 'string' && value ? value : fallback;
}

function readStringArrayStorage(key: string, fallback: string[]): string[] {
  const value = readStorage<unknown>(key, fallback);
  if (!Array.isArray(value)) return fallback;
  return value.filter((item): item is string => typeof item === 'string');
}

function writeStorage<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeFolders(parsed: unknown): Folder[] | null {
  if (!Array.isArray(parsed)) return null;

  const now = Date.now();
  const folders: Folder[] = [];
  const seen = new Set<string>();

  for (const item of parsed) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    folders.push({
      id,
      name:
        typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Untitled Folder',
      parentId: typeof item.parentId === 'string' && item.parentId ? item.parentId : null,
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : now,
    });
  }

  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  return folders.map((folder) => {
    if (!folder.parentId) return folder;
    if (!byId.has(folder.parentId)) return { ...folder, parentId: null };

    const visited = new Set<string>([folder.id]);
    let parentId: string | null = folder.parentId;
    while (parentId) {
      if (visited.has(parentId)) return { ...folder, parentId: null };
      visited.add(parentId);
      parentId = byId.get(parentId)?.parentId ?? null;
    }
    return folder;
  });
}

function sanitizeNotes(parsed: unknown, validFolderIds: Set<string>): NoteDoc[] | null {
  if (!Array.isArray(parsed)) return null;

  const now = Date.now();
  const notes: NoteDoc[] = [];
  const seen = new Set<string>();

  for (const item of parsed) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const tags = Array.isArray(item.tags)
      ? Array.from(
          new Set(
            item.tags.filter(
              (tag): tag is string => typeof tag === 'string' && tag.trim().length > 0
            )
          )
        )
      : [];

    notes.push({
      id,
      title: typeof item.title === 'string' ? item.title : 'Untitled Note',
      content: typeof item.content === 'string' ? item.content : '',
      folderId:
        typeof item.folderId === 'string' && validFolderIds.has(item.folderId)
          ? item.folderId
          : null,
      tags,
      pinned: typeof item.pinned === 'boolean' ? item.pinned : undefined,
      targetWordCount:
        typeof item.targetWordCount === 'number' && item.targetWordCount > 0
          ? item.targetWordCount
          : null,
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : now,
      updatedAt:
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : now,
    });
  }

  return notes;
}

function sanitizeTemplates(parsed: unknown): NoteTemplate[] | null {
  if (!Array.isArray(parsed)) return null;

  const now = Date.now();
  const templates: NoteTemplate[] = [];
  const seen = new Set<string>();

  for (const item of parsed) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);

    templates.push({
      id,
      name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Untitled Template',
      content: typeof item.content === 'string' ? item.content : '',
      tags: Array.isArray(item.tags)
        ? Array.from(
            new Set(
              item.tags.filter(
                (tag): tag is string => typeof tag === 'string' && tag.trim().length > 0
              )
            )
          )
        : [],
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : now,
    });
  }

  return templates;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '');
}

export function useWorkspace() {
  const [folders, setFolders] = useState<Folder[]>(() =>
    readSanitizedStorage(STORAGE_KEYS.FOLDERS, SEED_FOLDERS, sanitizeFolders)
  );
  const [notes, setNotes] = useState<NoteDoc[]>(() => {
    const validFolderIds = new Set(folders.map((folder) => folder.id));
    return readSanitizedStorage(STORAGE_KEYS.NOTES, SEED_NOTES, (parsed) =>
      sanitizeNotes(parsed, validFolderIds)
    );
  });
  const [templates, setTemplates] = useState<NoteTemplate[]>(() =>
    readSanitizedStorage(STORAGE_KEYS.TEMPLATES, SEED_TEMPLATES, sanitizeTemplates)
  );
  const [activeNoteId, setActiveNoteId] = useState<string | null>(() =>
    readStringStorage(STORAGE_KEYS.ACTIVE_NOTE, SEED_NOTES[0]?.id ?? null)
  );
  const [expandedFolderIds, setExpandedFolderIds] = useState<string[]>(() =>
    readStringArrayStorage(
      STORAGE_KEYS.EXPANDED_FOLDERS,
      SEED_FOLDERS.map((f) => f.id)
    )
  );
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const stored = readStorage<unknown>(STORAGE_KEYS.VIEW_MODE, 'split');
    return stored === 'edit' || stored === 'split' || stored === 'preview' ? stored : 'split';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = readStorage<ThemeMode | null>(STORAGE_KEYS.THEME, null);
    if (saved === 'light' || saved === 'dark') return saved;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });
  const [splitRatio, setSplitRatio] = useState<number>(() => {
    const stored = readStorage<unknown>(STORAGE_KEYS.SPLIT_RATIO, 0.5);
    return typeof stored === 'number' && Number.isFinite(stored)
      ? Math.min(0.72, Math.max(0.28, stored))
      : 0.5;
  });
  const [sortMode, setSortMode] = useState<NoteSortMode>(() => {
    const stored = readStorage<unknown>(STORAGE_KEYS.SORT_MODE, 'updated');
    return stored === 'updated' || stored === 'title' || stored === 'created'
      ? stored
      : 'updated';
  });
  const [navHistory, setNavHistory] = useState<{ stack: string[]; index: number }>(() => {
    const initial = readStringStorage(STORAGE_KEYS.ACTIVE_NOTE, SEED_NOTES[0]?.id ?? null);
    return initial ? { stack: [initial], index: 0 } : { stack: [], index: -1 };
  });

  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  const hasMountedNotesRef = useRef(false);
  const latestNotesRef = useRef(notes);
  latestNotesRef.current = notes;
  const saveTimerRef = useRef<number | null>(null);

  // Persist workspace entities
  useEffect(() => {
    if (!writeStorage(STORAGE_KEYS.FOLDERS, folders)) {
      setSaveStatus('error');
    }
  }, [folders]);

  useEffect(() => {
    if (!writeStorage(STORAGE_KEYS.TEMPLATES, templates)) {
      setSaveStatus('error');
    }
  }, [templates]);

  useEffect(() => {
    if (!hasMountedNotesRef.current) {
      hasMountedNotesRef.current = true;
      return;
    }

    setSaveStatus('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = window.setTimeout(() => {
      const saved = writeStorage(STORAGE_KEYS.NOTES, latestNotesRef.current);
      saveTimerRef.current = null;
      setSaveStatus(saved ? 'saved' : 'error');
    }, 350);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [notes]);

  // Flush any pending save before tab close/reload
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        writeStorage(STORAGE_KEYS.NOTES, latestNotesRef.current);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.ACTIVE_NOTE, activeNoteId);
  }, [activeNoteId]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.EXPANDED_FOLDERS, expandedFolderIds);
  }, [expandedFolderIds]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.VIEW_MODE, viewMode);
  }, [viewMode]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.SPLIT_RATIO, splitRatio);
  }, [splitRatio]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.SORT_MODE, sortMode);
  }, [sortMode]);

  // Sync dark mode class on <html>
  useEffect(() => {
    writeStorage(STORAGE_KEYS.THEME, theme);
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Ensure activeNoteId always points to a valid note if notes exist
  const activeNote = useMemo(() => {
    if (notes.length === 0) return null;
    return notes.find((n) => n.id === activeNoteId) ?? notes[0];
  }, [notes, activeNoteId]);

  // Collect all tags with document counts. Content edits keep the same tag arrays,
  // so reuse the previous result instead of rebuilding it on every keystroke.
  const tagCountsCacheRef = useRef<{
    entries: { id: string; tags: string[] }[];
    value: { tag: string; count: number }[];
  }>({ entries: [], value: [] });

  const tagCounts = useMemo(() => {
    const previous = tagCountsCacheRef.current;
    const canReuse =
      previous.entries.length === notes.length &&
      notes.every((note, index) => {
        const entry = previous.entries[index];
        return entry && entry.id === note.id && entry.tags === note.tags;
      });
    if (canReuse) return previous.value;

    const counts = new Map<string, number>();
    for (const note of notes) {
      for (const tag of note.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    const value = Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

    tagCountsCacheRef.current = {
      entries: notes.map((note) => ({ id: note.id, tags: note.tags })),
      value,
    };
    return value;
  }, [notes]);

  // Filtered notes by tag (used when selectedTag is active)
  const tagFilteredNotes = useMemo(() => {
    if (!selectedTag) return notes;
    return notes.filter((n) => n.tags.includes(selectedTag));
  }, [notes, selectedTag]);

  // Debounced search keeps typing responsive while full-text scanning runs after a short pause.
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 120);

  // Instant full-text search matches (respects selectedTag if one is active, or searches all)
  const searchResults = useMemo(() => {
    if (!debouncedSearchQuery.trim()) return EMPTY_SEARCH_RESULTS;
    const pool = selectedTag ? tagFilteredNotes : notes;
    return searchNotes(pool, folders, debouncedSearchQuery);
  }, [debouncedSearchQuery, selectedTag, tagFilteredNotes, notes, folders]);

  const navigateToNote = useCallback((noteId: string | null) => {
    setActiveNoteId(noteId);
    if (!noteId) return;
    setNavHistory((prev) => {
      if (prev.stack[prev.index] === noteId) return prev;
      const truncated = prev.stack.slice(0, prev.index + 1);
      truncated.push(noteId);
      const capped = truncated.length > 50 ? truncated.slice(truncated.length - 50) : truncated;
      return {
        stack: capped,
        index: capped.length - 1,
      };
    });
  }, []);

  const validNoteIdSet = useMemo(() => new Set(notes.map((n) => n.id)), [notes]);

  const backTargetIndex = useMemo(() => {
    const currentId = activeNote?.id ?? null;
    for (let i = navHistory.index - 1; i >= 0; i--) {
      const candidate = navHistory.stack[i];
      if (validNoteIdSet.has(candidate) && candidate !== currentId) {
        return i;
      }
    }
    return -1;
  }, [navHistory, validNoteIdSet, activeNote?.id]);

  const forwardTargetIndex = useMemo(() => {
    const currentId = activeNote?.id ?? null;
    for (let i = navHistory.index + 1; i < navHistory.stack.length; i++) {
      const candidate = navHistory.stack[i];
      if (validNoteIdSet.has(candidate) && candidate !== currentId) {
        return i;
      }
    }
    return -1;
  }, [navHistory, validNoteIdSet, activeNote?.id]);

  const goBack = useCallback(() => {
    if (backTargetIndex === -1) return;
    const targetId = navHistory.stack[backTargetIndex];
    setActiveNoteId(targetId);
    setNavHistory((prev) => ({ ...prev, index: backTargetIndex }));
  }, [backTargetIndex, navHistory.stack]);

  const goForward = useCallback(() => {
    if (forwardTargetIndex === -1) return;
    const targetId = navHistory.stack[forwardTargetIndex];
    setActiveNoteId(targetId);
    setNavHistory((prev) => ({ ...prev, index: forwardTargetIndex }));
  }, [forwardTargetIndex, navHistory.stack]);

  const toggleFolderExpanded = useCallback((folderId: string) => {
    setExpandedFolderIds((prev) =>
      prev.includes(folderId) ? prev.filter((id) => id !== folderId) : [...prev, folderId]
    );
  }, []);

  const expandFolder = useCallback((folderId: string) => {
    setExpandedFolderIds((prev) => (prev.includes(folderId) ? prev : [...prev, folderId]));
  }, []);

  const expandAllFolders = useCallback(() => {
    setExpandedFolderIds(folders.map((f) => f.id));
  }, [folders]);

  const collapseAllFolders = useCallback(() => {
    setExpandedFolderIds([]);
  }, []);

  const createFolder = useCallback(
    (name: string, parentId: string | null = null) => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const newFolder: Folder = {
        id: generateId('folder'),
        name: trimmed,
        parentId,
        createdAt: Date.now(),
      };
      setFolders((prev) => [...prev, newFolder]);
      if (parentId) expandFolder(parentId);
      expandFolder(newFolder.id);
      return newFolder;
    },
    [expandFolder]
  );

  const renameFolder = useCallback((folderId: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setFolders((prev) =>
      prev.map((f) => (f.id === folderId ? { ...f, name: trimmed } : f))
    );
  }, []);

  const getDescendantFolderIds = useCallback(
    (rootFolderId: string): string[] => {
      const ids = [rootFolderId];
      const queue = [rootFolderId];
      while (queue.length > 0) {
        const current = queue.shift()!;
        const children = folders.filter((f) => f.parentId === current);
        for (const child of children) {
          ids.push(child.id);
          queue.push(child.id);
        }
      }
      return ids;
    },
    [folders]
  );

  const moveFolder = useCallback(
    (folderId: string, targetParentId: string | null) => {
      if (folderId === targetParentId) return false;
      if (targetParentId) {
        const descendants = new Set(getDescendantFolderIds(folderId));
        if (descendants.has(targetParentId)) return false;
      }

      const target = folders.find((f) => f.id === folderId);
      if (!target || target.parentId === targetParentId) return false;

      setFolders((prev) =>
        prev.map((f) => (f.id === folderId ? { ...f, parentId: targetParentId } : f))
      );
      if (targetParentId) {
        expandFolder(targetParentId);
      }
      return true;
    },
    [folders, getDescendantFolderIds, expandFolder]
  );

  const deleteFolder = useCallback(
    (folderId: string): DeletedFolderSnapshot => {
      const idsToDelete = new Set(getDescendantFolderIds(folderId));
      const removedFolders = folders.filter((folder) => idsToDelete.has(folder.id));
      const removedNotes = notes.filter(
        (note) => note.folderId && idsToDelete.has(note.folderId)
      );

      setFolders((prev) => prev.filter((folder) => !idsToDelete.has(folder.id)));
      setNotes((prev) =>
        prev.filter((note) => !note.folderId || !idsToDelete.has(note.folderId))
      );
      setExpandedFolderIds((prev) => prev.filter((id) => !idsToDelete.has(id)));

      if (activeNoteId && removedNotes.some((note) => note.id === activeNoteId)) {
        const remaining = notes.filter(
          (note) => !note.folderId || !idsToDelete.has(note.folderId)
        );
        navigateToNote(remaining[0]?.id ?? null);
      }

      return { folders: removedFolders, notes: removedNotes };
    },
    [folders, notes, getDescendantFolderIds, activeNoteId, navigateToNote]
  );

  const restoreDeletedFolder = useCallback(
    (snapshot: DeletedFolderSnapshot) => {
      if (snapshot.folders.length === 0 && snapshot.notes.length === 0) return;

      setFolders((prev) => {
        const existing = new Set(prev.map((folder) => folder.id));
        const restored = snapshot.folders.filter((folder) => !existing.has(folder.id));
        if (restored.length === 0) return prev;

        const validIds = new Set([...prev.map((folder) => folder.id), ...restored.map((folder) => folder.id)]);
        const safeRestored = restored.map((folder) =>
          folder.parentId && !validIds.has(folder.parentId) ? { ...folder, parentId: null } : folder
        );
        return [...prev, ...safeRestored];
      });

      setNotes((prev) => {
        const existing = new Set(prev.map((note) => note.id));
        const restored = snapshot.notes.filter((note) => !existing.has(note.id));
        return restored.length > 0 ? [...restored, ...prev] : prev;
      });

      setExpandedFolderIds((prev) => {
        const next = new Set(prev);
        for (const folder of snapshot.folders) {
          next.add(folder.id);
        }
        return Array.from(next);
      });

      if (snapshot.notes.length > 0) {
        navigateToNote(snapshot.notes[0].id);
      }
    },
    [navigateToNote]
  );

  const createNote = useCallback(
    (folderId: string | null = null, initialTitle = 'Untitled Note') => {
      const now = Date.now();
      const newNote: NoteDoc = {
        id: generateId('note'),
        title: initialTitle,
        content: `# ${initialTitle}\n\n`,
        folderId,
        tags: selectedTag ? [selectedTag] : [],
        createdAt: now,
        updatedAt: now,
      };
      setNotes((prev) => [newNote, ...prev]);
      navigateToNote(newNote.id);
      setSearchQuery('');
      if (folderId) expandFolder(folderId);
      return newNote;
    },
    [expandFolder, selectedTag, navigateToNote]
  );

  const updateNote = useCallback(
    (
      noteId: string,
      patch: Partial<
        Pick<NoteDoc, 'title' | 'content' | 'folderId' | 'tags' | 'targetWordCount' | 'pinned'>
      >
    ) => {
      setNotes((prev) =>
        prev.map((note) =>
          note.id === noteId
            ? {
                ...note,
                ...patch,
                updatedAt: Date.now(),
              }
            : note
        )
      );
    },
    []
  );

  const toggleNotePinned = useCallback((noteId: string) => {
    setNotes((prev) =>
      prev.map((note) => (note.id === noteId ? { ...note, pinned: !note.pinned } : note))
    );
  }, []);

  const deleteNote = useCallback(
    (noteId: string): NoteDoc | null => {
      const deleted = notes.find((n) => n.id === noteId) ?? null;
      if (!deleted) return null;

      setNotes((prev) => {
        const remaining = prev.filter((n) => n.id !== noteId);
        if (activeNoteId === noteId) {
          setActiveNoteId(remaining[0]?.id ?? null);
        }
        return remaining;
      });

      return deleted;
    },
    [notes, activeNoteId]
  );

  const restoreNote = useCallback(
    (note: NoteDoc) => {
      const folderStillExists = note.folderId
        ? folders.some((f) => f.id === note.folderId)
        : true;
      const safeNote: NoteDoc = folderStillExists ? note : { ...note, folderId: null };

      setNotes((prev) => {
        if (prev.some((n) => n.id === safeNote.id)) return prev;
        return [safeNote, ...prev];
      });
      navigateToNote(safeNote.id);
      if (safeNote.folderId) {
        expandFolder(safeNote.folderId);
      }
    },
    [folders, expandFolder, navigateToNote]
  );

  const addTagToNote = useCallback((noteId: string, rawTag: string) => {
    const clean = normalizeTag(rawTag);
    if (!clean) return;
    setNotes((prev) =>
      prev.map((note) => {
        if (note.id !== noteId) return note;
        if (note.tags.includes(clean)) return note;
        return {
          ...note,
          tags: [...note.tags, clean],
          updatedAt: Date.now(),
        };
      })
    );
  }, []);

  const removeTagFromNote = useCallback(
    (noteId: string, tagToRemove: string) => {
      setNotes((prev) =>
        prev.map((note) => {
          if (note.id !== noteId) return note;
          return {
            ...note,
            tags: note.tags.filter((t) => t !== tagToRemove),
            updatedAt: Date.now(),
          };
        })
      );
    },
    []
  );

  const saveNoteAsTemplate = useCallback((note: NoteDoc, templateName: string) => {
    const trimmed = templateName.trim() || note.title.trim() || 'Untitled Template';
    const newTemplate: NoteTemplate = {
      id: generateId('tpl'),
      name: trimmed,
      content: note.content,
      tags: [...note.tags],
      createdAt: Date.now(),
    };
    setTemplates((prev) => [newTemplate, ...prev]);
    return newTemplate;
  }, []);

  const createNoteFromTemplate = useCallback(
    (templateId: string, folderId: string | null = null) => {
      const tpl = templates.find((t) => t.id === templateId);
      if (!tpl) return null;
      const now = Date.now();
      const newNote: NoteDoc = {
        id: generateId('note'),
        title: tpl.name,
        content: tpl.content,
        folderId,
        tags: [...tpl.tags],
        createdAt: now,
        updatedAt: now,
      };
      setNotes((prev) => [newNote, ...prev]);
      navigateToNote(newNote.id);
      setSelectedTag(null);
      setSearchQuery('');
      if (folderId) expandFolder(folderId);
      return newNote;
    },
    [templates, expandFolder, navigateToNote]
  );

  const deleteTemplate = useCallback((templateId: string) => {
    setTemplates((prev) => prev.filter((t) => t.id !== templateId));
  }, []);

  const importMarkdownFiles = useCallback(
    (files: { name: string; content: string }[], folderId: string | null = null) => {
      if (files.length === 0) return [];
      const now = Date.now();
      const importedNotes: NoteDoc[] = files.map((file, idx) => {
        const parsed = parseImportedMarkdownFile(file.name, file.content);
        return {
          id: generateId('note'),
          title: parsed.title,
          content: parsed.content,
          folderId,
          tags: parsed.tags,
          createdAt: now + idx,
          updatedAt: now + idx,
        };
      });

      setNotes((prev) => [...importedNotes, ...prev]);
      navigateToNote(importedNotes[0].id);
      setSelectedTag(null);
      setSearchQuery('');
      if (folderId) expandFolder(folderId);
      return importedNotes;
    },
    [expandFolder, navigateToNote]
  );

  const exportWorkspaceBackup = useCallback((): WorkspaceBackup => {
    return {
      version: 1,
      exportedAt: Date.now(),
      folders,
      notes,
      templates,
    };
  }, [folders, notes, templates]);

  const restoreWorkspaceBackup = useCallback((backup: WorkspaceBackup) => {
    setFolders(backup.folders);
    setNotes(backup.notes);
    setTemplates(backup.templates);
    const firstId = backup.notes[0]?.id ?? null;
    setActiveNoteId(firstId);
    setNavHistory(firstId ? { stack: [firstId], index: 0 } : { stack: [], index: -1 });
    setExpandedFolderIds(backup.folders.filter((f) => f.parentId === null).map((f) => f.id));
    setSelectedTag(null);
    setSearchQuery('');
  }, []);

  const resetToSampleWorkspace = useCallback(() => {
    setFolders(SEED_FOLDERS);
    setNotes(SEED_NOTES);
    setTemplates(SEED_TEMPLATES);
    const firstId = SEED_NOTES[0].id;
    setActiveNoteId(firstId);
    setNavHistory({ stack: [firstId], index: 0 });
    setExpandedFolderIds(SEED_FOLDERS.map((f) => f.id));
    setSelectedTag(null);
    setSearchQuery('');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  return {
    folders,
    notes,
    templates,
    activeNote,
    activeNoteId: activeNote?.id ?? null,
    setActiveNoteId: navigateToNote,
    canGoBack: backTargetIndex !== -1,
    canGoForward: forwardTargetIndex !== -1,
    goBack,
    goForward,
    expandedFolderIds,
    toggleFolderExpanded,
    expandFolder,
    expandAllFolders,
    collapseAllFolders,
    createFolder,
    renameFolder,
    moveFolder,
    deleteFolder,
    restoreDeletedFolder,
    getDescendantFolderIds,
    createNote,
    updateNote,
    toggleNotePinned,
    deleteNote,
    restoreNote,
    addTagToNote,
    removeTagFromNote,
    saveNoteAsTemplate,
    createNoteFromTemplate,
    deleteTemplate,
    importMarkdownFiles,
    exportWorkspaceBackup,
    restoreWorkspaceBackup,
    tagCounts,
    selectedTag,
    setSelectedTag,
    tagFilteredNotes,
    searchQuery,
    setSearchQuery,
    searchResults,
    sortMode,
    setSortMode,
    viewMode,
    setViewMode,
    theme,
    toggleTheme,
    sidebarOpen,
    setSidebarOpen,
    focusMode,
    setFocusMode,
    splitRatio,
    setSplitRatio,
    saveStatus,
    resetToSampleWorkspace,
  };
}
